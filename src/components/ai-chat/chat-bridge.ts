'use client'

import { useEffect, useRef } from 'react'

import type { ComposerRef } from './chat-composer'

/**
 * Pages in the workspace panel sit outside the chat's own tree, so they reach
 * the open conversation through a window event: "Ask in chat" on a book puts
 * the book into the composer beside it.
 */
export const CHAT_ATTACH_EVENT = 'ck:chat-attach'

export type ChatAttachDetail = { ref: ComposerRef }

export function attachToChat(ref: ComposerRef) {
  window.dispatchEvent(
    new CustomEvent<ChatAttachDetail>(CHAT_ATTACH_EVENT, { detail: { ref } })
  )
}

/** Calls `onAttach` whenever a page asks the chat to take a highlight or book. */
export function useChatAttach(onAttach: (ref: ComposerRef) => void) {
  const latest = useRef(onAttach)
  useEffect(() => {
    latest.current = onAttach
  })
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<ChatAttachDetail>).detail
      if (detail?.ref) latest.current(detail.ref)
    }
    window.addEventListener(CHAT_ATTACH_EVENT, listener)
    return () => window.removeEventListener(CHAT_ATTACH_EVENT, listener)
  }, [])
}
