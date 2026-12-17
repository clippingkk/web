'use client'

import { useState } from 'react'

import { ChatApiError, useConversation } from '@/components/ai-chat/chat-client'
import ChatThread from '@/components/ai-chat/chat-thread'
import type { ShellViewer } from '@/components/shell/types'
import { useTranslation } from '@/i18n/client'

import type { ActiveChat } from './use-chat-session'

type ChatPaneProps = {
  active: ActiveChat
  viewer: ShellViewer
  onStarted: (id: string) => void
  onTitle: (id: string, title: string) => void
  onAnswered: (id: string) => void
  onMissing: () => void
}

/** Loads a stored conversation before handing it to the thread. */
function ChatPane({
  active,
  viewer,
  onStarted,
  onTitle,
  onAnswered,
  onMissing,
}: ChatPaneProps) {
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

export default ChatPane
