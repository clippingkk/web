import { APICallError, simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

type DoStream = MockLanguageModelV4['doStream']
export type ModelCall = Parameters<DoStream>[0]
type StreamResult = Awaited<ReturnType<DoStream>>
type StreamPart =
  StreamResult['stream'] extends ReadableStream<infer Part> ? Part : never
type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>
type Usage = Extract<StreamPart, { type: 'finish' }>['usage']

/**
 * What the model sends back for one call, as the provider's stream parts.
 * Throwing is the provider refusing the request before it streams.
 */
export type FakeReply = (
  call: ModelCall
) => StreamPart[] | Promise<StreamPart[]>

export function usage(input: number, output: number, cacheRead = 0): Usage {
  return {
    inputTokens: {
      total: input + cacheRead,
      noCache: input,
      cacheRead,
      cacheWrite: 0,
    },
    outputTokens: { total: output, text: output, reasoning: 0 },
  }
}

const finish = (tokens: Usage): StreamPart => ({
  type: 'finish',
  finishReason: { unified: 'stop', raw: 'end_turn' },
  usage: tokens,
})

/**
 * The model's reply as Anthropic streams it: some thinking the reader must
 * never see, then JSON or text a few characters at a time.
 */
export function reply(content: unknown, tokens = usage(4, 2)): FakeReply {
  const text = typeof content === 'string' ? content : JSON.stringify(content)
  return () => [
    { type: 'stream-start', warnings: [] },
    { type: 'reasoning-start', id: 'r1' },
    { type: 'reasoning-delta', id: 'r1', delta: 'PRIVATE-REASONING' },
    { type: 'reasoning-end', id: 'r1' },
    { type: 'text-start', id: 't1' },
    ...(text.match(/.{1,16}/gs) ?? []).map((delta): StreamPart => ({
      type: 'text-delta',
      id: 't1',
      delta,
    })),
    { type: 'text-end', id: 't1' },
    finish(tokens),
  ]
}

/** Anthropic refusing the request, the way `@ai-sdk/anthropic` reports it. */
export function providerError(
  message: string,
  type = 'authentication_error',
  statusCode = 401
): FakeReply {
  return () => {
    throw new APICallError({
      message,
      url: 'https://api.anthropic.com/v1/messages',
      requestBodyValues: {},
      statusCode,
      responseBody: JSON.stringify({ type: 'error', error: { type, message } }),
      data: { type: 'error', error: { type, message } },
      isRetryable: false,
    })
  }
}

/** An error event in the middle of a stream, after the model wrote and billed something. */
export function streamError(
  message: string,
  type = 'overloaded_error'
): FakeReply {
  return () => [
    { type: 'stream-start', warnings: [] },
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: '{"gist":"' },
    { type: 'error', error: { type, message } },
    finish(usage(4, 2)),
  ]
}

function generated(parts: StreamPart[]): GenerateResult {
  const failure = parts.find((part) => part.type === 'error')
  if (failure) throw failure.error
  const end = parts.find((part) => part.type === 'finish')
  return {
    content: [
      {
        type: 'text',
        text: parts
          .map((part) => (part.type === 'text-delta' ? part.delta : ''))
          .join(''),
      },
    ],
    finishReason: end?.finishReason ?? { unified: 'stop', raw: 'end_turn' },
    usage: end?.usage ?? usage(0, 0),
    warnings: [],
  }
}

/**
 * A language model behind the real `streamText` / `generateText`, so tests run
 * the SDK's stream, output parsing and validation instead of a stand-in. Every
 * call, streamed or not, is recorded in `calls`.
 */
export function fakeModel(next: () => FakeReply) {
  const calls: ModelCall[] = []
  const model = new MockLanguageModelV4({
    provider: 'anthropic.messages',
    modelId: 'claude-sonnet-5-5',
    doStream: async (call) => {
      calls.push(call)
      const chunks = await next()(call)
      return {
        stream: simulateReadableStream({
          chunks,
          initialDelayInMs: null,
          chunkDelayInMs: null,
        }),
      }
    },
    doGenerate: async (call) => {
      calls.push(call)
      return generated(await next()(call))
    },
  })
  return { model, calls }
}

function textOf(content: unknown) {
  return typeof content === 'string'
    ? content
    : (content as { type: string; text?: string }[])
        .map((part) => part.text ?? '')
        .join('')
}

/** The reader data a call sent, which is the one user message. */
export function promptData<T>(call: ModelCall) {
  const user = call.prompt.filter(({ role }) => role === 'user').at(-1)
  return JSON.parse(textOf(user?.content)) as T
}

/** The instructions a call sent. */
export function promptSystem(call: ModelCall) {
  return JSON.stringify(
    call.prompt
      .filter(({ role }) => role === 'system')
      .map(({ content }) => textOf(content))
  )
}

/** The AG-UI envelope `useChat` posts, with `forwardedProps` as the feature's input. */
export function aiRequest(path: string, forwardedProps: unknown) {
  return new Request(`http://localhost/api/v2/ai/${path}`, {
    method: 'POST',
    body: JSON.stringify({
      threadId: 'thread',
      runId: 'run',
      messages: [],
      tools: [],
      context: [],
      forwardedProps,
    }),
  })
}

/** Each SSE event of a response body, parsed. */
export async function sseEvents(response: Response) {
  const body = await response.text()
  return body
    .split('\n\n')
    .filter((block) => block.startsWith('data: '))
    .map(
      (block) =>
        JSON.parse(block.slice('data: '.length)) as Record<string, unknown> & {
          type: string
          name?: string
          value?: unknown
          message?: string
        }
    )
}
