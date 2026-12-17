'use client'

import type { TFunction } from 'i18next'
import { Check, LoaderCircle, TriangleAlert } from 'lucide-react'

import { useTranslation } from '@/i18n/client'
import type { ChatUIMessage } from '@/lib/ai/chat'
import type { ChatToolName } from '@/lib/ai/chat-tools'
import { cn } from '@/lib/utils'

import { BookCard, BookPicks, Shelf } from './cards/book-cards'
import {
  ClippingCard,
  ClippingList,
  SharePreview,
} from './cards/clipping-cards'
import { ReaderList, StatsCard, YearCard } from './cards/misc-cards'

type MessagePart = ChatUIMessage['parts'][number]

/** A tool call in a message, whatever tool it is. */
export type ToolPart = Extract<MessagePart, { type: `tool-${string}` }>

export function isToolPart(part: MessagePart): part is ToolPart {
  return part.type.startsWith('tool-')
}

export function toolName(part: ToolPart) {
  return part.type.slice('tool-'.length) as ChatToolName
}

function runningLabel(t: TFunction, part: ToolPart) {
  const name = toolName(part)
  switch (part.type) {
    case 'tool-search_clippings': {
      const query = part.input?.query || part.input?.bookTitle
      if (part.input?.scope === 'public' && query) {
        return t('tools.search_clippings.runningPublic', { query })
      }
      return query
        ? t('tools.search_clippings.running', { query })
        : t('tools.search_clippings.runningAll')
    }
    case 'tool-get_yearly_report':
      return t('tools.get_yearly_report.running', {
        year: part.input?.year ?? '',
      })
    default:
      return t(`tools.${name}.running`)
  }
}

function doneLabel(t: TFunction, part: ToolPart) {
  if (part.state !== 'output-available') return ''
  switch (part.type) {
    case 'tool-search_clippings':
      return part.output.scope === 'public'
        ? t('tools.search_clippings.donePublic', { count: part.output.total })
        : t('tools.search_clippings.done', { count: part.output.total })
    case 'tool-list_books':
      return t('tools.list_books.done', { count: part.output.total })
    case 'tool-get_book':
      return t('tools.get_book.done', { title: part.output.title })
    case 'tool-find_readers':
      return t('tools.find_readers.done', { count: part.output.items.length })
    case 'tool-get_yearly_report':
      return t('tools.get_yearly_report.done', { year: part.output.year })
    case 'tool-recommend_books':
      return t('tools.recommend_books.done', {
        count: part.output.picks.length,
      })
    default:
      return t(`tools.${toolName(part)}.done`)
  }
}

/** The one-line trace of a tool call: running, done or failed. */
export function ToolChip({ part }: { part: ToolPart }) {
  const { t } = useTranslation(undefined, 'chat')
  const failed = part.state === 'output-error' || part.state === 'output-denied'
  const done = part.state === 'output-available'
  const label = failed
    ? t('tools.error')
    : done
      ? doneLabel(t, part)
      : runningLabel(t, part)
  return (
    <span
      className={cn(
        'border-lake-line text-lake-fg-muted motion-pop inline-flex h-7 max-w-full items-center gap-2 rounded-full border px-3 text-xs',
        !done && !failed && 'motion-shimmer'
      )}
      title={failed ? (part.errorText ?? undefined) : undefined}
    >
      {failed ? (
        <TriangleAlert
          className="text-lake-warning size-3.5 shrink-0"
          aria-hidden="true"
        />
      ) : done ? (
        <Check
          className="text-lake-success size-3.5 shrink-0"
          aria-hidden="true"
        />
      ) : (
        <LoaderCircle
          className="text-lake-accent-text size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  )
}

/** What a finished tool call shows under the chips; null when it has nothing to show. */
export function ToolResult({ part }: { part: ToolPart }) {
  if (part.state !== 'output-available') return null
  switch (part.type) {
    case 'tool-search_clippings':
      return <ClippingList items={part.output.items} />
    case 'tool-get_clipping':
      return (
        <div className="@page-sm:max-w-sm grid">
          <ClippingCard clipping={part.output} />
        </div>
      )
    case 'tool-list_books':
      return <Shelf items={part.output.items} />
    case 'tool-get_book':
      return <BookCard book={part.output} />
    case 'tool-find_readers':
      return <ReaderList items={part.output.items} />
    case 'tool-get_reading_stats':
      return <StatsCard output={part.output} />
    case 'tool-get_yearly_report':
      return <YearCard output={part.output} />
    case 'tool-make_share_card':
      return <SharePreview output={part.output} />
    case 'tool-recommend_books':
      return <BookPicks output={part.output} />
    default:
      return null
  }
}
