import { randomUUID } from 'node:crypto'

import type { Context } from '@opentelemetry/api'
import { EventType, type StreamChunk } from '@tanstack/ai'
import {
  APICallError,
  generateText,
  NoObjectGeneratedError,
  Output,
  RetryError,
  streamText,
  type LanguageModelUsage,
} from 'ai'
import type { z } from 'zod'

import { ApiError } from '../errors'
import {
  anthropicOptions,
  GENERATION_TIMEOUT_MS,
  MAX_OUTPUT_TOKENS,
  MAX_RETRIES,
  modelInput,
} from './call-settings'
import type { PaidRun } from './charge'
import { addCounts, tokenCounts } from './pricing'
import type { BuiltPrompt } from './prompts'
import { generationTelemetry, logGenerationFailure } from './telemetry'

const GENERATION_FAILED = 'AI generation failed. Please try again.'

export type AIUseCase =
  | 'book_summary'
  | 'passage_note'
  | 'recommendations'
  | 'reading_portrait'
  | 'comment_rewrite'

export type GenerationRequest = {
  useCase: AIUseCase
  prompt: BuiltPrompt
  /** The credits held for this call (`holdRun`), which its usage is added to. */
  charge: PaidRun
  signal?: AbortSignal
  /** The browser's run ids, echoed back on the stream. */
  run?: { threadId: string; runId: string }
  /** The span this model call belongs to. */
  parent?: Context
}

/** `toServerSentEventsResponse` takes a controller, so this bridges a signal into one. */
export function controllerFor(signal?: AbortSignal) {
  const controller = new AbortController()
  if (signal?.aborted) controller.abort(signal.reason)
  signal?.addEventListener('abort', () => controller.abort(signal.reason), {
    once: true,
    signal: controller.signal,
  })
  return controller
}

const ERROR_TYPE = /^[a-z][a-z0-9_]{0,63}$/

/**
 * What the logs say went wrong: Anthropic's error type (`authentication_error`,
 * `overloaded_error`, …) or a label of ours. Never the error's message, which
 * can quote a key, a request id, or the reader's text.
 */
export function providerErrorCode(error: unknown): string {
  if (RetryError.isInstance(error)) return providerErrorCode(error.lastError)
  if (APICallError.isInstance(error)) {
    const type = (error.data as { error?: { type?: unknown } } | undefined)
      ?.error?.type
    if (typeof type === 'string' && ERROR_TYPE.test(type)) return type
    return error.statusCode ? `http_${error.statusCode}` : 'api_call_error'
  }
  if (NoObjectGeneratedError.isInstance(error)) return 'invalid_output'
  // An error event in the middle of a stream arrives as Anthropic's own object.
  if (error && typeof error === 'object' && 'type' in error) {
    const { type } = error as { type: unknown }
    if (typeof type === 'string' && ERROR_TYPE.test(type)) return type
  }
  return 'unknown'
}

/**
 * What a reader is told about anything that went wrong. Provider errors can
 * quote a key prefix, a request id, or the model's raw reply, and database
 * errors can name a host, so the browser only ever gets our own message.
 */
export function generationFailure(
  useCase: AIUseCase,
  error: unknown,
  code = providerErrorCode(error)
) {
  if (error instanceof ApiError) return error
  logGenerationFailure(useCase, code)
  return new ApiError(GENERATION_FAILED, 502, 'AI_GENERATION_FAILED')
}

/**
 * The settings every call shares, and the bookkeeping around it: each step's
 * usage goes to the held credits and to the metrics.
 */
function modelCall({
  useCase,
  prompt,
  charge,
  signal,
  parent,
}: GenerationRequest) {
  const telemetry = generationTelemetry(useCase, charge.modelId, parent)
  const timeout = AbortSignal.timeout(GENERATION_TIMEOUT_MS)
  return {
    telemetry,
    /** A timeout is a failure; the reader leaving is not. */
    code: (error: unknown) =>
      timeout.aborted && !signal?.aborted
        ? 'timeout'
        : providerErrorCode(error),
    options: {
      model: charge.model,
      ...modelInput(prompt),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: MAX_RETRIES,
      abortSignal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      providerOptions: { anthropic: anthropicOptions },
      // No SDK integration may record the prompt or the reply: both are the reader's text.
      telemetry: {
        isEnabled: false,
        recordInputs: false,
        recordOutputs: false,
      },
      onStepEnd: ({ usage }: { usage: LanguageModelUsage }) => {
        charge.counts = addCounts(charge.counts, tokenCounts(usage))
        charge.steps += 1
        telemetry.usage(usage)
      },
    },
  }
}

/**
 * Streams an object as JSON text. `useChat` renders it as `partial`, then
 * `final`, from these events (the same ones TanStack AI's `chat` emits):
 * `structured-output.start`, the text message, `structured-output.complete`
 * and `RUN_FINISHED`. Reasoning is never sent. A failure ends the stream with
 * our own `RUN_ERROR`; the reader leaving ends it quietly.
 */
export async function* streamAIObject<TSchema extends z.ZodType>(
  request: GenerationRequest,
  schema: TSchema
): AsyncGenerator<StreamChunk> {
  const { useCase, signal } = request
  const run = request.run ?? {
    threadId: `${useCase}:${randomUUID()}`,
    runId: randomUUID(),
  }
  const call = modelCall(request)
  const messageId = randomUUID()
  let raw = ''
  let writing = false
  try {
    const result = streamText({
      ...call.options,
      output: Output.object({ schema }),
      // The default logs the provider's error, which may quote anything.
      onError: () => {},
    })
    let failure: unknown
    for await (const part of result.fullStream) {
      if (part.type === 'error' || part.type === 'abort') {
        failure ??=
          part.type === 'error' ? part.error : new Error('Generation aborted')
        continue
      }
      if (part.type !== 'text-delta' || !part.text) continue
      const timestamp = Date.now()
      if (!writing) {
        writing = true
        yield {
          type: EventType.CUSTOM,
          name: 'structured-output.start',
          value: { messageId },
          timestamp,
        }
        yield {
          type: EventType.TEXT_MESSAGE_START,
          messageId,
          role: 'assistant',
          timestamp,
        }
      }
      raw += part.text
      yield {
        type: EventType.TEXT_MESSAGE_CONTENT,
        messageId,
        delta: part.text,
        timestamp,
      }
    }
    if (writing)
      yield {
        type: EventType.TEXT_MESSAGE_END,
        messageId,
        timestamp: Date.now(),
      }
    if (failure !== undefined) throw failure
    // Parsed and checked against the schema; a reply that fails throws here.
    const object = (await result.output) as z.infer<TSchema>
    call.telemetry.finish('success')
    yield {
      type: EventType.CUSTOM,
      name: 'structured-output.complete',
      value: { object, raw, messageId },
      timestamp: Date.now(),
    }
    yield {
      type: EventType.RUN_FINISHED,
      ...run,
      finishReason: 'stop',
      timestamp: Date.now(),
    }
  } catch (error) {
    if (signal?.aborted) {
      call.telemetry.finish('cancelled')
      return
    }
    call.telemetry.finish('error')
    logGenerationFailure(useCase, call.code(error))
    yield {
      type: EventType.RUN_ERROR,
      message: GENERATION_FAILED,
      code: 'AI_GENERATION_FAILED',
      timestamp: Date.now(),
    }
  } finally {
    // The reader left mid-stream; a finished call already recorded its outcome.
    call.telemetry.finish('cancelled')
  }
}

type CallOptions = ReturnType<typeof modelCall>['options']

async function generate<T>(
  request: GenerationRequest,
  run: (options: CallOptions) => Promise<T>
): Promise<T> {
  const call = modelCall(request)
  try {
    const value = await run(call.options)
    call.telemetry.finish('success')
    return value
  } catch (error) {
    call.telemetry.finish(request.signal?.aborted ? 'cancelled' : 'error')
    throw generationFailure(request.useCase, error, call.code(error))
  }
}

export function generateAIObject<TSchema extends z.ZodType>(
  request: GenerationRequest,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  return generate(request, async (options) => {
    const result = await generateText({
      ...options,
      output: Output.object({ schema }),
    })
    // Parsed and checked against the schema; a reply that fails throws here.
    return result.output as z.infer<TSchema>
  })
}

export function generateAIText(request: GenerationRequest): Promise<string> {
  return generate(request, async (options) => {
    const result = await generateText(options)
    return result.text
  })
}
