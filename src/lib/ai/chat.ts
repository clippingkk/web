import type { UIMessage } from 'ai'
import { z } from 'zod'

import type { ChatToolInput, ChatToolName, ChatToolOutput } from './chat-tools'

/** The chat's wire contract, shared by the route, the web client and docs/ai-chat.md. */

/** The models a reader can pick. Auto is the server's `AI_CHAT_MODEL`. */
export const CHAT_MODELS = ['auto'] as const
export type ChatModelChoice = (typeof CHAT_MODELS)[number]

export const MAX_TEXT_LENGTH = 4000
export const MAX_TITLE_LENGTH = 120

/** A question typed while signed out waits here for the reader to sign in. */
export const PENDING_ASK_KEY = 'ck:pending-ask'
export const PENDING_ASK_TTL_MS = 24 * 60 * 60 * 1000
export type PendingAsk = { text: string; model: ChatModelChoice; at: number }

export const chatRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('clipping'), id: z.number().int().positive() }),
  z.object({
    kind: z.literal('book'),
    doubanId: z.string().min(1).max(64),
  }),
])
export type ChatRef = z.infer<typeof chatRefSchema>

export type ChatMetadata = {
  createdAt: string
  /** Whole credits this answer cost, with `finish`. */
  credits?: number
  /** Whole credits left afterwards, with `finish`. */
  remaining?: number
}

export type ChatDataParts = {
  ref: ChatRef
  /** Transient, on a new conversation's first answer: the title it was given. */
  title: { title: string }
}

export type ChatUITools = {
  [N in ChatToolName]: { input: ChatToolInput<N>; output: ChatToolOutput<N> }
}

export type ChatUIMessage = UIMessage<ChatMetadata, ChatDataParts, ChatUITools>

const userPartSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text: z.string().max(MAX_TEXT_LENGTH),
  }),
  z.object({ type: z.literal('data-ref'), data: chatRefSchema }),
])

export const chatRequestSchema = z.discriminatedUnion('trigger', [
  z.object({
    trigger: z.literal('submit-message'),
    id: z.uuid(),
    message: z.object({
      id: z.string().min(1).max(64),
      role: z.literal('user'),
      parts: z.array(userPartSchema).min(1).max(4),
    }),
    model: z.enum(CHAT_MODELS).default('auto'),
    timeZone: z.string().max(64).optional(),
  }),
  z.object({
    trigger: z.literal('regenerate-message'),
    id: z.uuid(),
    model: z.enum(CHAT_MODELS).default('auto'),
    timeZone: z.string().max(64).optional(),
  }),
])
export type ChatRequest = z.infer<typeof chatRequestSchema>

export type ConversationSummary = {
  id: string
  title: string | null
  lastMessageAt: string
  createdAt: string
}

export type Conversation = ConversationSummary & {
  messages: ChatUIMessage[]
}

/** The reader's typed text, without refs or tool output. */
export function messageText(message: Pick<ChatUIMessage, 'parts'>) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('')
    .trim()
}
