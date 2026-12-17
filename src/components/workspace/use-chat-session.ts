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
import { chatHref, chatIdFromPath, isChatId, isChatPath } from '@/lib/workspace'

export type ActiveChat = {
  id: string
  /** Not on the server yet: nothing to load. */
  fresh: boolean
  ask?: string | null
}

/** The open conversation, for a reload while a page shows in the panel. */
const SESSION_KEY = 'ck:chat'

function newId() {
  return crypto.randomUUID()
}

function readSession() {
  try {
    const id = window.sessionStorage.getItem(SESSION_KEY)
    return isChatId(id) ? id : null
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
 * Keeps the URL on the open conversation without a navigation: `/chat/<id>`,
 * or `/` for a new one. Only the chat alone carries it: with a page in the
 * panel the URL belongs to that page, and the conversation waits in session
 * storage instead.
 */
function writeUrl(id: string | null, mode: 'push' | 'replace') {
  writeSession(id)
  if (!isChatPath(window.location.pathname)) return
  const url = chatHref(id)
  if (`${window.location.pathname}${window.location.search}` === url) return
  if (mode === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
}

type ChatSessionOptions = {
  /** The page's path: `/chat/<id>` names the open conversation. */
  pathname: string
  /** `?ask=1`: back from signing in with a question waiting on this device. */
  hasPendingAsk: boolean
  /** The page arrived at isn't the chat alone. */
  arrivedInPanel: boolean
}

/**
 * Which conversation the chat column shows. It lives above the panel, so
 * opening a book or a setting never interrupts an answer.
 */
export function useChatSession({
  pathname,
  hasPendingAsk,
  arrivedInPanel,
}: ChatSessionOptions) {
  const queryClient = useQueryClient()
  const touch = useTouchConversation()
  // A conversation chosen on arrival (`/chat/<id>`, a waiting question) or since.
  const [chosen, setChosen] = useState<ActiveChat | null>(() => {
    // Back from sign-in: the question asked while signed out sends itself.
    const pending = hasPendingAsk ? readPendingAsk() : null
    if (pending) return { id: newId(), fresh: true, ask: pending.text }
    const fromUrl = chatIdFromPath(pathname)
    return fromUrl ? { id: fromUrl, fresh: false } : null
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
  // The thread's own effect has usually sent it already and moved the URL to
  // `/chat/<id>`: only a URL still carrying `?ask=1` goes back to `/`.
  useEffect(() => {
    if (!hasPendingAsk) return
    clearPendingAsk()
    if (window.location.pathname === '/' && window.location.search) {
      window.history.replaceState(null, '', '/')
    }
  }, [hasPendingAsk])

  // The URL moved to another conversation without us: back and forward, or a
  // link to `/` (a new chat) or to `/chat/<id>`. Our own URL writes land here
  // too, already in step.
  const urlChat = isChatPath(pathname) ? chatIdFromPath(pathname) : undefined
  useEffect(() => {
    if (urlChat === undefined) return
    // `/chat/<not an id>`: a new chat, at its own URL.
    if (urlChat === null && window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/')
    }
    writeSession(urlChat)
    setActive((current) => {
      if (urlChat === null) {
        return current.fresh ? current : { id: newId(), fresh: true }
      }
      return current.id === urlChat ? current : { id: urlChat, fresh: false }
    })
  }, [urlChat, setActive])

  // A conversation that hasn't been asked anything yet is already new.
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

  // The first question: the conversation exists now, under its own URL.
  // The thread keeps its messages (it decided `fresh` when it mounted), and
  // New chat starts another one from here on.
  const onStarted = useCallback(
    (id: string) => {
      setActive((current) =>
        current.id === id ? { id, fresh: false } : current
      )
      writeUrl(id, 'replace')
      touch({ id, title: null })
    },
    [setActive, touch]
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
