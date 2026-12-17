'use client'

import Tooltip from '@annatarhe/lake-ui/tooltip'
import { BookOpen, Check, Copy, Info, Quote, RotateCcw } from 'lucide-react'
import { memo, useState } from 'react'

import { useTranslation } from '@/i18n/client'
import { type ChatUIMessage, messageText } from '@/lib/ai/chat'

import ChatMarkdown from './chat-markdown'
import { isToolPart, ToolChip, type ToolPart, ToolResult } from './tool-parts'

type Segment =
  | { kind: 'tools'; key: string; parts: ToolPart[] }
  | { kind: 'text'; key: string; text: string; streaming: boolean }

/** Consecutive tool calls share one row of chips; consecutive text reads as one. */
function segmentsOf(message: ChatUIMessage): Segment[] {
  const segments: Segment[] = []
  message.parts.forEach((part, i) => {
    const last = segments.at(-1)
    if (isToolPart(part)) {
      if (last?.kind === 'tools') last.parts.push(part)
      else segments.push({ kind: 'tools', key: `tools-${i}`, parts: [part] })
      return
    }
    if (part.type === 'text') {
      if (!part.text) return
      const streaming = part.state === 'streaming'
      if (last?.kind === 'text') {
        last.text += part.text
        last.streaming = streaming
      } else {
        segments.push({
          kind: 'text',
          key: `text-${i}`,
          text: part.text,
          streaming,
        })
      }
    }
  })
  return segments
}

export const UserMessage = memo(function UserMessage({
  message,
}: {
  message: ChatUIMessage
}) {
  const { t } = useTranslation(undefined, 'chat')
  const refs = message.parts.flatMap((part) =>
    part.type === 'data-ref' ? [part.data] : []
  )
  return (
    <li className="motion-rise flex flex-col items-end gap-1.5">
      {refs.length > 0 ? (
        <ul className="flex flex-wrap justify-end gap-1.5">
          {refs.map((ref) => (
            <li
              key={ref.kind === 'book' ? ref.doubanId : ref.id}
              className="bg-lake-accent-soft text-lake-accent-text rounded-lake-control inline-flex h-6 items-center gap-1.5 px-2 text-xs"
            >
              {ref.kind === 'book' ? (
                <BookOpen className="size-3" aria-hidden="true" />
              ) : (
                <Quote className="size-3" aria-hidden="true" />
              )}
              {ref.kind === 'book'
                ? t('thread.attachedBook')
                : t('thread.attachedClipping', { id: ref.id })}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="bg-lake-surface-muted text-lake-fg max-w-[min(32rem,85%)] rounded-2xl rounded-br-md px-4 py-2.5 text-[0.9375rem] leading-relaxed whitespace-pre-wrap">
        {messageText(message)}
      </p>
    </li>
  )
})

type AssistantMessageProps = {
  message: ChatUIMessage
  streaming: boolean
  /** Only the last answer can be written again. */
  onRegenerate?: () => void
}

export const AssistantMessage = memo(function AssistantMessage({
  message,
  streaming,
  onRegenerate,
}: AssistantMessageProps) {
  const { t } = useTranslation(undefined, 'chat')
  const [copied, setCopied] = useState(false)
  const segments = segmentsOf(message)
  const credits = message.metadata?.credits
  const text = messageText(message)
  const toolCount = message.parts.filter(isToolPart).length

  return (
    <li
      className="motion-rise flex flex-col gap-4"
      aria-busy={streaming || undefined}
    >
      <span className="sr-only">{t('thread.assistant')}</span>
      {segments.length === 0 && streaming ? (
        <span className="text-lake-fg-muted motion-shimmer text-sm">
          {t('thread.thinking')}
        </span>
      ) : null}
      {segments.map((segment) =>
        segment.kind === 'tools' ? (
          <div key={segment.key} className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {segment.parts.map((part) => (
                <ToolChip key={part.toolCallId} part={part} />
              ))}
            </div>
            {segment.parts.map((part) => (
              <ToolResult key={part.toolCallId} part={part} />
            ))}
          </div>
        ) : (
          <ChatMarkdown
            key={segment.key}
            text={segment.text}
            streaming={streaming && segment.streaming}
          />
        )
      )}
      {!streaming && (text || credits !== undefined) ? (
        <div className="text-lake-fg-subtle -ml-2 flex items-center gap-1 text-xs">
          {text ? (
            <button
              type="button"
              aria-label={copied ? t('thread.copied') : t('thread.copy')}
              title={copied ? t('thread.copied') : t('thread.copy')}
              onClick={async () => {
                await navigator.clipboard.writeText(text)
                setCopied(true)
                window.setTimeout(() => setCopied(false), 1600)
              }}
              className="hover:text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring grid size-8 place-items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
          {credits !== undefined ? (
            <AnswerInfo
              credits={credits}
              tools={toolCount}
              at={message.metadata?.createdAt}
            />
          ) : null}
          {onRegenerate ? (
            <button
              type="button"
              aria-label={t('thread.regenerate')}
              title={t('thread.regenerate')}
              onClick={onRegenerate}
              className="hover:text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring grid size-8 place-items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
})

/**
 * What an answer took, behind an icon beside Copy: credits stay out of the
 * conversation itself (the menu's ring shows the balance).
 */
function AnswerInfo({
  credits,
  tools,
  at,
}: {
  credits: number
  tools: number
  at?: string
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const time = at
    ? new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(at))
    : null
  return (
    <Tooltip
      side="top"
      content={
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-xs">
          <dt className="opacity-70">{t('thread.infoCredits')}</dt>
          <dd className="tabular-nums">{credits}</dd>
          <dt className="opacity-70">{t('thread.infoTools')}</dt>
          <dd className="tabular-nums">{tools}</dd>
          {time ? (
            <>
              <dt className="opacity-70">{t('thread.infoTime')}</dt>
              <dd>{time}</dd>
            </>
          ) : null}
        </dl>
      }
    >
      <button
        type="button"
        aria-label={t('thread.info', { count: credits })}
        className="hover:text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring grid size-8 place-items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </button>
    </Tooltip>
  )
}
