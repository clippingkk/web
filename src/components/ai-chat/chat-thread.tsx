'use client'

import { useChat } from '@ai-sdk/react'
import { useQueryClient } from '@tanstack/react-query'
import { DefaultChatTransport } from 'ai'
import { RotateCcw } from 'lucide-react'
import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'

import { useTranslation } from '@/i18n/client'
import type { ChatModelChoice, ChatUIMessage } from '@/lib/ai/chat'
import type { ChatClipping } from '@/lib/ai/chat-tools'

import { type ChatActions, ChatActionsProvider } from './chat-actions'
import { useChatAttach } from './chat-bridge'
import { chatKeys, useCredits, useSetRemaining } from './chat-client'
import ChatComposer, { type ComposerRef } from './chat-composer'
import { AssistantMessage, UserMessage } from './chat-message'
import ClippingDetail from './clipping-detail'
import { LowCredits, OutOfCredits } from './credits-meter'
import { useRotatingPlaceholder } from './use-rotating-placeholder'

export type ChatThreadProps = {
  id: string
  initialMessages: ChatUIMessage[]
  viewer: { name: string; slug: string }
  /** A question to send as soon as the thread opens (the signed-out one). */
  initialAsk?: string | null
  /** The first question of a new conversation was accepted. */
  onStarted: (id: string) => void
  /** The server named the conversation. */
  onTitle: (id: string, title: string) => void
  /** An answer finished: the conversation moves to the top of the list. */
  onAnswered: (id: string) => void
}

type Exhausted = { plan: 'free' | 'premium'; resetsAt: string | null }

/** An HTTP refusal from the chat route, before any answer streamed. */
function refusalOf(error: unknown) {
  const status = (error as { statusCode?: number }).statusCode
  if (typeof status !== 'number') return null
  let body: {
    code?: string
    plan?: 'free' | 'premium'
    resetsAt?: string | null
  } = {}
  try {
    body = JSON.parse((error as { responseBody?: string }).responseBody ?? '{}')
  } catch {
    // not JSON: the status alone says enough
  }
  return { status, ...body }
}

const EMPTY_SUGGESTIONS = ['recent', 'year', 'share', 'next'] as const

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}

/** One conversation: its messages, the composer, and the highlight sheet. */
function ChatThread({
  id,
  initialMessages,
  viewer,
  initialAsk,
  onStarted,
  onTitle,
  onAnswered,
}: ChatThreadProps) {
  const { t } = useTranslation(undefined, 'chat')
  const queryClient = useQueryClient()
  const credits = useCredits()
  const setRemaining = useSetRemaining()
  const [input, setInput] = useState('')
  const [refs, setRefs] = useState<ComposerRef[]>([])
  const [model, setModel] = useState<ChatModelChoice>('auto')
  const [exhausted, setExhausted] = useState<Exhausted | null>(null)
  const [detail, setDetail] = useState<{
    clipping: ChatClipping
    view: 'detail' | 'share'
  } | null>(null)
  const modelRef = useRef(model)
  modelRef.current = model
  const lastSent = useRef<{ text: string; refs: ComposerRef[] } | null>(null)
  const started = useRef(initialMessages.length > 0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)

  const transport = useMemo(
    () =>
      new DefaultChatTransport<ChatUIMessage>({
        api: '/api/v3/chat',
        prepareSendMessagesRequest: ({ id: chatId, messages, trigger }) => ({
          body:
            trigger === 'submit-message'
              ? {
                  id: chatId,
                  trigger,
                  message: messages.at(-1),
                  model: modelRef.current,
                  timeZone: timeZone(),
                }
              : {
                  id: chatId,
                  trigger,
                  model: modelRef.current,
                  timeZone: timeZone(),
                },
        }),
      }),
    []
  )

  const {
    messages,
    sendMessage,
    regenerate,
    stop,
    status,
    error,
    clearError,
    setMessages,
  } = useChat<ChatUIMessage>({
    id,
    messages: initialMessages,
    transport,
    onData: (part) => {
      if (part.type === 'data-title') onTitle(id, part.data.title)
    },
    onFinish: ({ message, isError }) => {
      const remaining = message.metadata?.remaining
      if (typeof remaining === 'number') setRemaining(remaining)
      if (!isError) onAnswered(id)
    },
    onError: (failure) => {
      const refusal = refusalOf(failure)
      if (!refusal) return
      // Refused before anything was stored: take the question back.
      setMessages((current) =>
        current.at(-1)?.role === 'user' ? current.slice(0, -1) : current
      )
      if (lastSent.current) {
        setInput(lastSent.current.text)
        setRefs(lastSent.current.refs)
      }
      clearError()
      if (refusal.status === 402) {
        setExhausted({
          plan: refusal.plan ?? 'free',
          resetsAt: refusal.resetsAt ?? null,
        })
        void queryClient.invalidateQueries({ queryKey: chatKeys.credits })
      } else if (refusal.status === 429) {
        toast.error(t('thread.rateLimited'))
      } else if (refusal.status === 503) {
        toast.error(t('thread.unavailable'))
      } else {
        toast.error(t('thread.failed'))
      }
    },
  })

  const busy = status === 'submitted' || status === 'streaming'
  const balance = credits.data
  // A refill, or a plan bought in another tab, starts a new period: its own
  // end date and credits again. That lifts the block a refusal put up.
  const refilled =
    !!exhausted &&
    !!balance &&
    balance.remaining > 0 &&
    balance.resetsAt !== exhausted.resetsAt
  const outOfCredits =
    (exhausted && !refilled ? exhausted : null) ??
    (balance && balance.remaining <= 0
      ? { plan: balance.plan, resetsAt: balance.resetsAt }
      : null)
  const canAsk = !busy && !outOfCredits

  const scrollToEnd = useCallback((smooth: boolean) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  // Follow the answer as it is written, unless the reader scrolled up to read.
  useEffect(() => {
    if (atBottom.current) scrollToEnd(false)
  }, [messages, scrollToEnd])

  useEffect(() => {
    scrollToEnd(false)
  }, [scrollToEnd])

  const send = useCallback(
    (text: string, extra: ComposerRef[] = []) => {
      const trimmed = text.trim()
      if (!trimmed || !canAsk) return
      const attached = [...refs, ...extra].filter(
        (ref, i, all) => all.findIndex((r) => r.key === ref.key) === i
      )
      lastSent.current = { text: trimmed, refs: attached }
      setInput('')
      setRefs([])
      atBottom.current = true
      if (!started.current) {
        started.current = true
        onStarted(id)
      }
      void sendMessage({
        parts: [
          ...attached
            .slice(0, 3)
            .map((ref) => ({ type: 'data-ref' as const, data: ref.ref })),
          { type: 'text' as const, text: trimmed },
        ],
      })
      requestAnimationFrame(() => scrollToEnd(true))
    },
    [canAsk, refs, id, onStarted, sendMessage, scrollToEnd]
  )

  // The signed-out question, sent once.
  const askedInitial = useRef(false)
  useEffect(() => {
    if (!initialAsk || askedInitial.current) return
    askedInitial.current = true
    send(initialAsk)
  }, [initialAsk, send])

  const actions = useMemo<ChatActions>(
    () => ({
      openClipping: (clipping, view = 'detail') =>
        setDetail({ clipping, view }),
      ask: (text, ref) => send(text, ref ? [ref] : []),
      attach: (ref) => {
        setRefs((current) =>
          current.some((r) => r.key === ref.key)
            ? current
            : [...current, ref].slice(-3)
        )
        requestAnimationFrame(() => textareaRef.current?.focus())
      },
      canAsk,
    }),
    [send, canAsk]
  )
  // "Ask in chat" from a page in the panel
  useChatAttach(actions.attach)

  const placeholder = useRotatingPlaceholder(messages.length === 0 && !input)
  const empty = messages.length === 0
  const last = messages.at(-1)
  const streamError = status === 'error' && error && !refusalOf(error)

  const composer = (
    <ChatComposer
      variant={empty ? 'hero' : 'dock'}
      value={input}
      onValueChange={setInput}
      onSubmit={() => send(input)}
      onStop={() => void stop()}
      busy={busy}
      disabled={!!outOfCredits}
      placeholder={empty ? placeholder : t('composer.followUp')}
      model={model}
      onModelChange={setModel}
      refs={refs}
      onRemoveRef={(key) =>
        setRefs((current) => current.filter((r) => r.key !== key))
      }
      notice={
        outOfCredits ? (
          <OutOfCredits
            plan={outOfCredits.plan}
            resetsAt={outOfCredits.resetsAt}
          />
        ) : null
      }
      focusOnMount
      textareaRef={textareaRef}
    />
  )

  return (
    <ChatActionsProvider value={actions}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          onScroll={(event) => {
            const el = event.currentTarget
            atBottom.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 80
          }}
          className="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]"
        >
          {empty ? (
            <div className="@page-sm:px-6 mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center gap-6 px-4 py-10">
              <div className="flex flex-col gap-2 text-center">
                <h1
                  className="motion-rise type-title font-reading text-lake-fg text-balance"
                  style={{ '--i': 0 } as React.CSSProperties}
                >
                  {t('hero.greeting', { name: viewer.name })}
                </h1>
                <p
                  className="motion-rise text-lake-fg-muted text-sm"
                  style={{ '--i': 1 } as React.CSSProperties}
                >
                  {t('hero.greetingLede')}
                </p>
              </div>
              <div
                className="motion-rise flex flex-col gap-2"
                style={{ '--i': 2 } as React.CSSProperties}
              >
                {balance ? <LowCredits balance={balance} /> : null}
                {composer}
              </div>
              <ul className="flex flex-wrap justify-center gap-2">
                {EMPTY_SUGGESTIONS.map((key, i) => (
                  <li
                    key={key}
                    className="motion-rise"
                    style={{ '--i': 3 + i } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      disabled={!canAsk}
                      onClick={() => send(t(`suggestions.${key}`))}
                      className="border-lake-line text-lake-fg-muted hover:border-lake-line-strong hover:text-lake-fg focus-visible:ring-lake-ring h-8 rounded-full border px-3.5 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2 disabled:opacity-50"
                    >
                      {t(`suggestions.${key}`)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ol className="@page-sm:px-6 mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-8 pb-10">
              {messages.map((message, i) =>
                message.role === 'user' ? (
                  <UserMessage key={message.id} message={message} />
                ) : (
                  <AssistantMessage
                    key={message.id}
                    message={message}
                    streaming={busy && i === messages.length - 1}
                    onRegenerate={
                      !busy && i === messages.length - 1 && !outOfCredits
                        ? () => void regenerate()
                        : undefined
                    }
                  />
                )
              )}
              {status === 'submitted' && last?.role === 'user' ? (
                <li className="text-lake-fg-muted motion-shimmer text-sm">
                  {t('thread.thinking')}
                </li>
              ) : null}
              {streamError ? (
                <li
                  role="alert"
                  className="bg-lake-surface-muted rounded-lake-control flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                >
                  <span className="text-lake-fg-muted">
                    {last?.role === 'assistant' && last.metadata?.credits
                      ? t('thread.stopped')
                      : t('thread.stoppedFree')}
                  </span>
                  <button
                    type="button"
                    disabled={!!outOfCredits}
                    onClick={() => {
                      clearError()
                      void regenerate()
                    }}
                    className="text-lake-accent-text focus-visible:ring-lake-ring inline-flex items-center gap-1.5 rounded font-medium outline-none hover:underline focus-visible:ring-2 disabled:opacity-50"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    {t('thread.retry')}
                  </button>
                </li>
              ) : null}
            </ol>
          )}
        </div>
        {empty ? null : (
          <div className="bg-lake-canvas @page-sm:px-6 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
              {balance ? <LowCredits balance={balance} /> : null}
              {composer}
            </div>
          </div>
        )}
      </div>
      <ClippingDetail
        clipping={detail?.clipping ?? null}
        view={detail?.view ?? 'detail'}
        onViewChange={(view) =>
          setDetail((current) => current && { ...current, view })
        }
        onClose={() => setDetail(null)}
      />
    </ChatActionsProvider>
  )
}

export default ChatThread
