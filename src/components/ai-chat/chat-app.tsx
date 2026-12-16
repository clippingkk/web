'use client'

import IconButton from '@annatarhe/lake-ui/icon-button'
import Sheet from '@annatarhe/lake-ui/sheet'
import { useQueryClient } from '@tanstack/react-query'
import { Menu as MenuIcon, SquarePen } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { ShellViewer } from '@/components/shell/types'
import { useTranslation } from '@/i18n/client'

import {
  ChatApiError,
  chatKeys,
  clearPendingAsk,
  readPendingAsk,
  useConversation,
  useConversations,
  useTouchConversation,
} from './chat-client'
import ChatSidebar from './chat-sidebar'
import ChatThread from './chat-thread'

type Active = {
  id: string
  /** Not on the server yet: nothing to load. */
  fresh: boolean
  ask?: string | null
}

type ChatAppProps = {
  viewer: ShellViewer
  /** `?c=` on arrival. */
  conversationId: string | null
  /** `?ask=1`: back from signing in with a question waiting on this device. */
  hasPendingAsk: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function newId() {
  return crypto.randomUUID()
}

/** Keeps `?c=` in step without a navigation, which would remount the page. */
function writeUrl(id: string | null, mode: 'push' | 'replace') {
  const url = id ? `/?c=${id}` : '/'
  if (`${window.location.pathname}${window.location.search}` === url) return
  if (mode === 'push') window.history.pushState(null, '', url)
  else window.history.replaceState(null, '', url)
}

/**
 * `/` for a signed-in reader: conversations on the left, the open one on the
 * right. Switching conversations rewrites `?c=` in place.
 */
function ChatApp({ viewer, conversationId, hasPendingAsk }: ChatAppProps) {
  const { t } = useTranslation(undefined, 'chat')
  const queryClient = useQueryClient()
  const touch = useTouchConversation()
  const conversations = useConversations()
  const [drawer, setDrawer] = useState(false)
  const [active, setActive] = useState<Active>(() => {
    // Back from sign-in: the question asked while signed out sends itself.
    const pending = hasPendingAsk ? readPendingAsk() : null
    if (pending) return { id: newId(), fresh: true, ask: pending.text }
    return conversationId && UUID.test(conversationId)
      ? { id: conversationId, fresh: false }
      : { id: newId(), fresh: true }
  })

  // The question is on its way; it must not send again on a reload.
  useEffect(() => {
    if (!hasPendingAsk) return
    clearPendingAsk()
    writeUrl(null, 'replace')
  }, [hasPendingAsk])

  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get('c')
      setActive((current) =>
        id && UUID.test(id)
          ? current.id === id
            ? current
            : { id, fresh: false }
          : current.fresh
            ? current
            : { id: newId(), fresh: true }
      )
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const newChat = useCallback(() => {
    setActive((current) =>
      current.fresh && !current.ask ? current : { id: newId(), fresh: true }
    )
    writeUrl(null, 'push')
    setDrawer(false)
  }, [])

  const select = useCallback((id: string) => {
    setActive((current) => (current.id === id ? current : { id, fresh: false }))
    writeUrl(id, 'push')
    setDrawer(false)
  }, [])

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

  const title = useMemo(() => {
    const found = conversations.data?.pages
      .flatMap((page) => page.items)
      .find((item) => item.id === active.id)
    return found?.title ?? null
  }, [conversations.data, active.id])

  const sidebar = (
    <ChatSidebar
      viewer={viewer}
      activeId={active.id}
      onSelect={select}
      onNewChat={newChat}
    />
  )

  return (
    <div className="bg-lake-canvas text-lake-fg flex h-dvh overflow-hidden">
      <aside className="border-lake-line bg-lake-surface hidden w-68 shrink-0 border-r lg:block">
        {sidebar}
      </aside>
      <Sheet
        isOpen={drawer}
        onClose={() => setDrawer(false)}
        side="left"
        width="max-w-72"
        ariaLabel={t('sidebar.open')}
        closeLabel={t('sidebar.close')}
        hideCloseButton
        bodyClassName="p-0"
      >
        {sidebar}
      </Sheet>
      <main id="main" className="flex min-w-0 flex-1 flex-col">
        <header className="border-lake-line flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
          <IconButton
            className="lg:hidden"
            variant="ghost"
            label={t('sidebar.open')}
            icon={<MenuIcon className="size-5" />}
            onClick={() => setDrawer(true)}
          />
          <h1 className="text-lake-fg min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
            {active.fresh && !title
              ? t('sidebar.newChat')
              : title || t('sidebar.untitled')}
          </h1>
          <IconButton
            className="lg:hidden"
            variant="ghost"
            label={t('sidebar.newChat')}
            icon={<SquarePen className="size-5" />}
            onClick={newChat}
          />
        </header>
        <ThreadLoader
          key={active.id}
          active={active}
          viewer={viewer}
          onStarted={onStarted}
          onTitle={onTitle}
          onAnswered={onAnswered}
          onMissing={newChat}
        />
      </main>
    </div>
  )
}

type ThreadLoaderProps = {
  active: Active
  viewer: ShellViewer
  onStarted: (id: string) => void
  onTitle: (id: string, title: string) => void
  onAnswered: (id: string) => void
  onMissing: () => void
}

/** Loads a stored conversation before handing it to the thread. */
function ThreadLoader({
  active,
  viewer,
  onStarted,
  onTitle,
  onAnswered,
  onMissing,
}: ThreadLoaderProps) {
  const { t } = useTranslation(undefined, 'chat')
  // Decided once: a new conversation that gets its first answer stays mounted.
  const [fresh] = useState(active.fresh)
  const conversation = useConversation(fresh ? null : active.id)

  if (!fresh && conversation.isPending) {
    return (
      <div
        className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-10 sm:px-6"
        aria-busy="true"
      >
        <div className="bg-lake-surface-muted motion-shimmer ml-auto h-10 w-2/5 rounded-2xl" />
        <div className="flex flex-col gap-2">
          <div className="bg-lake-surface-muted motion-shimmer h-4 w-11/12 rounded" />
          <div className="bg-lake-surface-muted motion-shimmer h-4 w-4/5 rounded" />
          <div className="bg-lake-surface-muted motion-shimmer h-4 w-3/5 rounded" />
        </div>
      </div>
    )
  }

  if (!fresh && conversation.isError) {
    const missing =
      conversation.error instanceof ChatApiError &&
      conversation.error.status === 404
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-lake-fg-muted text-sm">
          {missing ? t('thread.notFound') : t('thread.loadFailed')}
        </p>
        <button
          type="button"
          onClick={missing ? onMissing : () => void conversation.refetch()}
          className="text-lake-accent-text text-sm font-medium hover:underline"
        >
          {missing ? t('sidebar.newChat') : t('thread.retry')}
        </button>
      </div>
    )
  }

  return (
    <ChatThread
      id={active.id}
      initialMessages={fresh ? [] : (conversation.data?.messages ?? [])}
      viewer={{ name: viewer.name, slug: viewer.slug }}
      initialAsk={active.ask}
      onStarted={onStarted}
      onTitle={onTitle}
      onAnswered={onAnswered}
    />
  )
}

export default ChatApp
