'use client'

import { createContext, useContext } from 'react'

import type { ChatClipping } from '@/lib/ai/chat-tools'

import type { ComposerRef } from './chat-composer'

export type ChatActions = {
  /** Opens the highlight's detail sheet, optionally on its share card. */
  openClipping: (clipping: ChatClipping, view?: 'detail' | 'share') => void
  /** Sends a question at once, about a highlight or book when given. */
  ask: (text: string, ref?: ComposerRef) => void
  /** Puts a highlight or book into the composer for the next question. */
  attach: (ref: ComposerRef) => void
  /** False while an answer is being written or nothing can be sent. */
  canAsk: boolean
}

const ChatActionsContext = createContext<ChatActions | null>(null)

export const ChatActionsProvider = ChatActionsContext.Provider

export function useChatActions() {
  const actions = useContext(ChatActionsContext)
  if (!actions) throw new Error('useChatActions outside a chat thread')
  return actions
}

export function clippingRef(
  clipping: Pick<ChatClipping, 'id' | 'book'>
): ComposerRef {
  return {
    key: `clipping:${clipping.id}`,
    kind: 'clipping',
    label: clipping.book.title || `#${clipping.id}`,
    ref: { kind: 'clipping', id: clipping.id },
  }
}

export function bookRef(book: {
  doubanId: string
  title: string
}): ComposerRef {
  return {
    key: `book:${book.doubanId}`,
    kind: 'book',
    label: book.title,
    ref: { kind: 'book', doubanId: book.doubanId },
  }
}
