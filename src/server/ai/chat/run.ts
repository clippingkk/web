import { randomUUID } from 'node:crypto'

import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic'
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateText,
  isStepCount,
  streamText,
  type FinishReason,
} from 'ai'
import { and, eq, isNull } from 'drizzle-orm'

import {
  chatRequestSchema,
  messageText,
  type ChatMetadata,
  type ChatRequest,
  type ChatUIMessage,
} from '@/lib/ai/chat'

import { requireUserId } from '../../auth'
import { getDatabase } from '../../db'
import { users } from '../../db/schema'
import { ApiError } from '../../errors'
import { boundedJson } from '../../http'
import { rateLimit } from '../../redis'
import {
  holdCredits,
  releaseHold,
  settleCredits,
  type Settled,
} from '../credits'
import {
  addCounts,
  creditsForBalance,
  NO_TOKENS,
  tokenCounts,
  type TokenCounts,
} from '../pricing'
import { chatInstructions, chatTitleInstructions } from '../prompts'
import {
  appendMessages,
  dropAfterLastUserMessage,
  loadMessages,
  openConversation,
  setTitle,
} from './conversations'
import { visibleClipping, type LibraryContext } from './library'
import { chatModel, titleModel } from './models'
import { chatTools } from './tools'

/** `POST /api/v3/chat` (docs/ai-chat.md). */

const MAX_BODY_BYTES = 64 * 1024
const MAX_STEPS = 8
const MAX_OUTPUT_TOKENS = 4_000
const REQUESTS_PER_MINUTE = 20
const MAX_REFS = 3
/** A title costs a fraction of a credit; holding one is plenty. */
const TITLE_HOLD_MICROS = 10_000
const STOPPED = 'The answer stopped before it finished.'

const anthropicOptions = {
  // One breakpoint at the end of the conversation: the next turn reads it all back from the cache.
  cacheControl: { type: 'ephemeral' },
  effort: 'low',
  // A refusal is retried on the model Anthropic picks for its category.
  fallbacks: 'default',
} satisfies AnthropicLanguageModelOptions

function validTimeZone(value?: string) {
  if (!value) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: value,
    }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

const today = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())

async function readerName(userId: number) {
  const row = await getDatabase().db.query.users.findFirst({
    columns: { name: true },
    where: and(eq(users.id, userId), isNull(users.deletedAt)),
  })
  return row?.name || 'this reader'
}

/** The new question as it will be stored: its text, and the refs the reader may see. */
async function userMessage(
  context: LibraryContext,
  message: Extract<ChatRequest, { trigger: 'submit-message' }>['message']
): Promise<ChatUIMessage> {
  const parts: ChatUIMessage['parts'] = []
  let refs = 0
  for (const part of message.parts) {
    if (part.type === 'text') {
      if (part.text.trim()) parts.push({ type: 'text', text: part.text.trim() })
      continue
    }
    if (refs >= MAX_REFS) continue
    if (
      part.data.kind === 'clipping' &&
      !(await visibleClipping(context, part.data.id))
    )
      continue
    refs += 1
    parts.push({ type: 'data-ref', data: part.data })
  }
  if (!messageText({ parts })) throw new ApiError('Ask a question', 400)
  return {
    id: message.id,
    role: 'user',
    parts,
    metadata: { createdAt: new Date().toISOString() },
  }
}

/** A ref reaches the model as a note it can follow with get_clipping or get_book. */
function refToText(
  part: Extract<ChatUIMessage['parts'][number], { type: 'data-ref' }>
) {
  const ref = part.data
  return {
    type: 'text' as const,
    text:
      ref.kind === 'clipping'
        ? `[The reader has highlight ${ref.id} open in the app.]`
        : `[The reader has the book with doubanId ${ref.doubanId} open in the app.]`,
  }
}

async function settle(
  usageId: number,
  model: string,
  counts: TokenCounts,
  steps: number,
  messageId: string
): Promise<Settled | null> {
  const charged =
    counts.input + counts.cacheRead + counts.cacheWrite + counts.output > 0
  if (!charged) {
    await releaseHold(usageId)
    return null
  }
  return settleCredits(usageId, { model, counts, steps, messageId })
}

/** Names a new conversation from its first question. Never fails the answer. */
async function writeTitle(
  userId: number,
  conversationId: string,
  question: string
): Promise<string | null> {
  const { id, model } = titleModel()
  const hold = await holdCredits(userId, {
    feature: 'title',
    model: id,
    conversationId,
    capMicros: TITLE_HOLD_MICROS,
  })
  let counts = NO_TOKENS
  try {
    const result = await generateText({
      model,
      instructions: chatTitleInstructions(),
      prompt: question.slice(0, 1_000),
      maxOutputTokens: 60,
      providerOptions: {
        anthropic: {
          thinking: { type: 'disabled' },
          effort: 'low',
        } satisfies AnthropicLanguageModelOptions,
      },
    })
    counts = tokenCounts(result.totalUsage)
    const title = result.text
      .replaceAll(/["“”«»「」]/g, '')
      .replace(/[.。]$/, '')
      .trim()
      .slice(0, 120)
    if (!title) return null
    await setTitle(conversationId, title)
    return title
  } finally {
    await settle(hold.usageId, id, counts, 1, '')
  }
}

export async function handleChat(request: Request): Promise<Response> {
  const userId = await requireUserId(request)
  const limit = await rateLimit(`ck:ai:chat:${userId}`, REQUESTS_PER_MINUTE, 60)
  if (!limit.allowed)
    throw new ApiError(
      'Too many questions at once. Try again in a minute.',
      429,
      'RATE_LIMITED'
    )
  const body = await boundedJson(request, chatRequestSchema, MAX_BODY_BYTES)
  const { id: modelId, model } = chatModel()
  const timeZone = validTimeZone(body.timeZone)
  const origin = new URL(request.url).origin
  const context: LibraryContext = {
    userId,
    timeZone,
    url: (path) => new URL(path, origin).toString(),
  }

  const conversation = await openConversation(userId, body.id, body.model)
  let history = await loadMessages(conversation.id)
  let question: ChatUIMessage | null = null
  if (body.trigger === 'submit-message') {
    if (history.some((message) => message.id === body.message.id))
      throw new ApiError('This message was already sent', 409, 'CONFLICT')
    question = await userMessage(context, body.message)
    history = [...history, question]
  } else {
    history = await dropAfterLastUserMessage(conversation.id, history)
  }

  // Throws 402 before anything is stored or streamed.
  const hold = await holdCredits(userId, {
    feature: 'chat',
    model: modelId,
    conversationId: conversation.id,
  })
  if (question) await appendMessages(userId, conversation.id, [question])

  const firstQuestion =
    question && !conversation.title && history.length === 1
      ? messageText(question)
      : ''
  const title = firstQuestion
    ? writeTitle(userId, conversation.id, firstQuestion).catch(
        (error: unknown) => {
          console.warn('ai: no conversation title', error)
          return null
        }
      )
    : Promise.resolve(null)

  const tools = chatTools(context)
  const instructions = chatInstructions({
    readerName: await readerName(userId),
    today: today(timeZone),
    timeZone,
  })
  const messageId = `msg_${randomUUID()}`
  const createdAt = new Date().toISOString()
  let counts = NO_TOKENS
  let steps = 0

  const stream = createUIMessageStream<ChatUIMessage>({
    originalMessages: history,
    onError: () => STOPPED,
    execute: async ({ writer }) => {
      let finishReason: FinishReason = 'other'
      let settled: Settled | null = null
      try {
        const result = streamText({
          model,
          instructions,
          messages: await convertToModelMessages<ChatUIMessage>(history, {
            tools,
            ignoreIncompleteToolCalls: true,
            convertDataPart: (part) =>
              part.type === 'data-ref' ? refToText(part) : undefined,
          }),
          tools,
          stopWhen: isStepCount(MAX_STEPS),
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          abortSignal: request.signal,
          providerOptions: { anthropic: anthropicOptions },
          onStepEnd: ({ usage }) => {
            counts = addCounts(counts, tokenCounts(usage))
            steps += 1
          },
        })
        for await (const chunk of result.toUIMessageStream<ChatUIMessage>({
          originalMessages: history,
          generateMessageId: () => messageId,
          sendFinish: false,
          sendReasoning: false,
          messageMetadata: ({ part }) =>
            part.type === 'start' ? { createdAt } : undefined,
          onError: (error) => {
            console.error('ai: chat run failed', error)
            return STOPPED
          },
        }))
          writer.write(chunk)
        finishReason = await Promise.resolve(result.finishReason).catch(
          () => 'error' as const
        )
      } finally {
        settled = await settle(hold.usageId, modelId, counts, steps, messageId)
      }
      const metadata: ChatMetadata = {
        createdAt,
        credits: settled?.credits ?? 0,
        remaining:
          settled?.remaining ?? creditsForBalance(hold.remainingMicros),
      }
      writer.write({ type: 'message-metadata', messageMetadata: metadata })
      const named = await title
      if (named)
        writer.write({
          type: 'data-title',
          data: { title: named },
          transient: true,
        })
      writer.write({ type: 'finish', finishReason, messageMetadata: metadata })
    },
    onEnd: async ({ responseMessage }) => {
      const answer = responseMessage.parts.filter(
        (part) => part.type !== 'step-start'
      )
      if (responseMessage.role !== 'assistant' || !answer.length) return
      await appendMessages(userId, conversation.id, [
        { ...responseMessage, id: responseMessage.id || messageId },
      ]).catch((error: unknown) =>
        console.error('ai: could not store the answer', error)
      )
    },
  })

  return createUIMessageStreamResponse({
    stream,
    headers: { 'Cache-Control': 'no-store' },
  })
}
