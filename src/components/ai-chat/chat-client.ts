'use client'

import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback } from 'react'

import type { ApiErrorResponse, ApiSuccessResponse } from '@/contracts/http'
import {
  type ChatModelChoice,
  type Conversation,
  type ConversationSummary,
  PENDING_ASK_KEY,
  PENDING_ASK_TTL_MS,
  type PendingAsk,
} from '@/lib/ai/chat'

/** What the chat's REST routes answer with when they refuse (docs/ai-chat.md). */
export class ChatApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorResponse | null
  ) {
    super(body?.error ?? `HTTP ${status}`)
    this.name = 'ChatApiError'
  }

  get code() {
    return this.body?.code
  }
}

async function readError(response: Response) {
  try {
    return (await response.json()) as ApiErrorResponse
  } catch {
    return null
  }
}

export async function chatFetch<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new ChatApiError(response.status, await readError(response))
  }
  // REST answers come in the API's envelope: `{ status, msg, data }`.
  const body = (await response.json()) as ApiSuccessResponse<T>
  return body.data
}

/** The chat route builds absolute links (iOS needs them); the web links by path. */
export function localPath(url: string) {
  try {
    const parsed = new URL(url, 'http://local.invalid')
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return url
  }
}

export const chatKeys = {
  all: ['ai-chat'] as const,
  conversations: ['ai-chat', 'conversations'] as const,
  conversation: (id: string) => ['ai-chat', 'conversation', id] as const,
  credits: ['ai-chat', 'credits'] as const,
}

export type CreditBalance = {
  plan: 'free' | 'premium'
  granted: number
  used: number
  remaining: number
  periodStart: string
  resetsAt: string
}

export function useCredits() {
  return useQuery({
    queryKey: chatKeys.credits,
    queryFn: () => chatFetch<CreditBalance>('/api/v3/credits'),
    staleTime: 30_000,
  })
}

/** Writes the balance an answer reported, so the meter moves without a request. */
export function useSetRemaining() {
  const queryClient = useQueryClient()
  return useCallback(
    (remaining: number) => {
      queryClient.setQueryData<CreditBalance>(chatKeys.credits, (current) =>
        current
          ? {
              ...current,
              remaining,
              used: Math.max(0, current.granted - remaining),
            }
          : current
      )
    },
    [queryClient]
  )
}

type ConversationPage = {
  items: ConversationSummary[]
  nextCursor: string | null
}

export function useConversations() {
  return useInfiniteQuery({
    queryKey: chatKeys.conversations,
    queryFn: ({ pageParam }) =>
      chatFetch<ConversationPage>(
        pageParam
          ? `/api/v3/chat/conversations?cursor=${encodeURIComponent(pageParam)}`
          : '/api/v3/chat/conversations'
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 15_000,
  })
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: chatKeys.conversation(id ?? 'none'),
    queryFn: () => chatFetch<Conversation>(`/api/v3/chat/conversations/${id}`),
    enabled: !!id,
    // A conversation is only ever changed by this tab's own chat.
    staleTime: Infinity,
    retry: (count, error) =>
      !(error instanceof ChatApiError && error.status === 404) && count < 2,
  })
}

/** Puts a conversation at the top of the list, or updates the one already there. */
export function useTouchConversation() {
  const queryClient = useQueryClient()
  return useCallback(
    (summary: Partial<ConversationSummary> & { id: string }) => {
      queryClient.setQueryData<InfiniteData<ConversationPage>>(
        chatKeys.conversations,
        (data) => {
          if (!data) return data
          let existing: ConversationSummary | undefined
          const pages = data.pages.map((page) => ({
            ...page,
            items: page.items.filter((item) => {
              if (item.id !== summary.id) return true
              existing = item
              return false
            }),
          }))
          const now = new Date().toISOString()
          const merged: ConversationSummary = {
            title: null,
            createdAt: now,
            ...existing,
            lastMessageAt: now,
            ...summary,
          }
          if (pages[0])
            pages[0] = { ...pages[0], items: [merged, ...pages[0].items] }
          return { ...data, pages }
        }
      )
    },
    [queryClient]
  )
}

export function useDropConversation() {
  const queryClient = useQueryClient()
  return useCallback(
    (id: string) => {
      queryClient.setQueryData<InfiniteData<ConversationPage>>(
        chatKeys.conversations,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== id),
            })),
          }
      )
      queryClient.removeQueries({ queryKey: chatKeys.conversation(id) })
    },
    [queryClient]
  )
}

export function readPendingAsk(now = Date.now()): PendingAsk | null {
  try {
    const raw = window.localStorage.getItem(PENDING_ASK_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<PendingAsk>
    if (
      typeof value.text !== 'string' ||
      !value.text.trim() ||
      typeof value.at !== 'number' ||
      now - value.at > PENDING_ASK_TTL_MS
    ) {
      return null
    }
    return { text: value.text, model: value.model ?? 'auto', at: value.at }
  } catch {
    return null
  }
}

export function savePendingAsk(text: string, model: ChatModelChoice) {
  try {
    const value: PendingAsk = { text, model, at: Date.now() }
    window.localStorage.setItem(PENDING_ASK_KEY, JSON.stringify(value))
  } catch {
    // Private mode: the question is lost, sign-in still works.
  }
}

export function clearPendingAsk() {
  try {
    window.localStorage.removeItem(PENDING_ASK_KEY)
  } catch {
    // nothing to clear
  }
}
