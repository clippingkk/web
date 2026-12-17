'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

import {
  chatKeys,
  clearPendingAsk,
  readPendingAsk,
  useTouchConversation,
} from '@/components/ai-chat/chat-client'

export type ActiveChat = {
  id: string
  /** Not on the server yet: nothing to load. */
  fresh: boolean
  ask?: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The open conversation, for a reload while a page shows in the panel. */
const SESSION_KEY = 'ck:chat'

function newId() {
  return crypto.randomUUID()
}

function readSession() {
  try {
    const id = window.sessionStorage.getItem(SESSION_KEY)
    return id && UUID.test(id) ? id : null
  } catch {
    return null
  }
}

let restoredCache: string | null | undefined

/** The stored conversation, read once per page load. */
function restoredSession() {
  if (restoredCache === undefined) restoredCache = readSession()
  return restoredCache
}

function noSubscription() {
  return () => {}
}

function writeSession(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(SESSION_KEY, id)
    else window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // private mode: a reload starts a new chat
  }
}

/**
 * Keeps `?c=` in step without a navigation. Only `/` carries it: with a page
 * in the panel the URL belongs to that page, and the conversation waits in
 * session storage instead.
 */
function writeUrl(id: string | null, mode: 'push' | 'replace') {
  writeSession(id)
  if (window.location.pathname !== '/') return
  const url = id ? `/?c=${id}` : '/'
  if (`${window.location.pathname}${window.location.search}` === url) return
  if (mode === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
}

type ChatSessionOptions = {
  /** `?c=` on arrival at `/`. */
  conversationId: string | null
  /** `?ask=1`: back from signing in with a question waiting on this device. */
  hasPendingAsk: boolean
  /** The page arrived at isn't `/`. */
  arrivedInPanel: boolean
}

/**
 * Which conversation the chat column shows. It lives above the panel, so
 * opening a book or a setting never interrupts an answer.
 */
export function useChatSession({
  conversationId,
  hasPendingAsk,
  arrivedInPanel,
}: ChatSessionOptions) {
  const queryClient = useQueryClient()
  const touch = useTouchConversation()
  // A conversation chosen on arrival (`?c=`, a waiting question) or since.
  const [chosen, setChosen] = useState<ActiveChat | null>(() => {
    // Back from sign-in: the question asked while signed out sends itself.
    const pending = hasPendingAsk ? readPendingAsk() : null
    if (pending) return { id: newId(), fresh: true, ask: pending.text }
    if (conversationId && UUID.test(conversationId)) {
      return { id: conversationId, fresh: false }
    }
    return null
  })
  const [blank] = useState<ActiveChat>(() => ({ id: newId(), fresh: true }))
  // Reloaded with a page in the panel: the conversation that was open. The
  // server can't see session storage, so it renders a new chat first.
  const restored = useSyncExternalStore(
    noSubscription,
    () => (arrivedInPanel && !chosen ? restoredSession() : null),
    () => null
  )
  const active = useMemo<ActiveChat>(
    () => chosen ?? (restored ? { id: restored, fresh: false } : blank),
    [chosen, restored, blank]
  )
  const activeRef = useRef(active)
  activeRef.current = active
  const setActive = useCallback(
    (update: (current: ActiveChat) => ActiveChat) =>
      setChosen((current) => update(current ?? activeRef.current)),
    []
  )

  // The question is on its way; it must not send again on a reload.
  useEffect(() => {
    if (!hasPendingAsk) return
    clearPendingAsk()
    writeUrl(null, 'replace')
  }, [hasPendingAsk])

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname !== '/') return
      const id = new URLSearchParams(window.location.search).get('c')
      setActive((current) =>
        id && UUID.test(id)
          ? current.id === id
            ? current
            : { id, fresh: false }
          : current
      )
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [setActive])

  const newChat = useCallback(() => {
    setActive((current) =>
      current.fresh && !current.ask ? current : { id: newId(), fresh: true }
    )
    writeUrl(null, 'push')
  }, [setActive])

  const select = useCallback(
    (id: string) => {
      setActive((current) =>
        current.id === id ? current : { id, fresh: false }
      )
      writeUrl(id, 'push')
    },
    [setActive]
  )

  // ⌘K / Ctrl+K: a new conversation.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        newChat()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [newChat])

  const onStarted = useCallback(
    (id: string) => {
      writeUrl(id, 'replace')
      touch({ id, title: null })
    },
    [touch]
  )
  const onTitle = useCallback(
    (id: string, title: string) => touch({ id, title }),
    [touch]
  )
  const onAnswered = useCallback(
    (id: string) => {
      touch({ id })
      // The stored copy is behind now; the next open reads it again.
      queryClient.removeQueries({ queryKey: chatKeys.conversation(id) })
    },
    [touch, queryClient]
  )

  return { active, newChat, select, onStarted, onTitle, onAnswered }
}

export type ChatSession = ReturnType<typeof useChatSession>
