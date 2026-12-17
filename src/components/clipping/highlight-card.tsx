'use client'

import { Globe, Lock, MessageSquare, PenLine } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'

import { useTranslation } from '@/i18n/client'
import type { ClippingExtras } from '@/lib/clipping-extras'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/format-date'

import { splitClippingLines } from './clipping-text'

export type HighlightCardClipping = {
  id: number
  content: string
  pageAt?: string | null
  createdAt?: string | null
  visible?: boolean | null
}

type HighlightCardProps = {
  clipping: HighlightCardClipping
  /** Source, Kindle note, reactions and comments, once they have loaded. */
  extras?: ClippingExtras | null
  /** The owner's view: say who can see the highlight. */
  showVisibility?: boolean
  /** The highlight's own page; the passage links there. */
  href?: Route
  /** Buttons at the end of the footer, e.g. Share and Ask. */
  actions?: React.ReactNode
  /** Draw the highlighter under the passage as it arrives. */
  marker?: boolean
  size?: 'md' | 'lg'
  /** Shorten long passages; the page shows them whole. */
  clamp?: boolean
  /** Position in a list, for the staggered arrival. */
  index?: number
  className?: string
}

const pill =
  'border-lake-line-strong inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[0.6875rem] leading-none'

/**
 * One highlight, the same everywhere: the passage, the reader's own Kindle
 * note, where it is in the book and where it came from, who may see it, and
 * what other readers did with it.
 */
function HighlightCard(props: HighlightCardProps) {
  const {
    clipping,
    extras,
    showVisibility = false,
    href,
    actions,
    marker = false,
    size = 'md',
    clamp = false,
    index,
    className,
  } = props
  const { t, i18n } = useTranslation(undefined, 'common')
  const text = splitClippingLines(clipping.content).join('\n')
  const date = formatDate(clipping.createdAt, i18n.language)
  const source =
    extras && extras.source !== 'unknown'
      ? t(`clipping.source.${extras.source}`)
      : null
  const isPublic = clipping.visible !== false
  const reactions = extras?.reactions ?? []
  const comments = extras?.commentsCount ?? 0

  const passage = (
    <span
      className={cn(marker && 'marker-sweep')}
      style={marker ? ({ '--i': 2 } as React.CSSProperties) : undefined}
    >
      {text}
    </span>
  )

  return (
    <article
      className={cn(
        'flex flex-col gap-3',
        index !== undefined && 'motion-rise',
        className
      )}
      style={
        index !== undefined
          ? ({ '--i': Math.min(index, 8) } as React.CSSProperties)
          : undefined
      }
    >
      <blockquote
        className={cn(
          'font-reading text-lake-fg text-pretty whitespace-pre-line',
          size === 'lg' ? 'type-quote-lg' : 'type-quote',
          clamp && 'line-clamp-[10]'
        )}
      >
        {href ? (
          <Link
            href={href}
            className="hover:text-lake-fg-muted focus-visible:ring-lake-ring rounded-sm transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            {passage}
          </Link>
        ) : (
          passage
        )}
      </blockquote>

      {extras?.note ? (
        <p className="bg-lake-surface-muted text-lake-fg rounded-lake-control flex gap-2 px-3 py-2 text-[0.8125rem] leading-relaxed">
          <PenLine
            className="text-lake-fg-subtle mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span className="whitespace-pre-line">
            <span className="text-lake-fg-subtle">{t('clipping.note')} · </span>
            {extras.note}
          </span>
        </p>
      ) : null}

      <div className="text-lake-fg-subtle flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        {clipping.pageAt ? (
          <span className="text-lake-fg-muted">{clipping.pageAt}</span>
        ) : null}
        {clipping.pageAt && date ? <span aria-hidden="true">·</span> : null}
        {date ? <span>{date}</span> : null}
        {source ? <span className={pill}>{source}</span> : null}
        {showVisibility ? (
          <span className={cn(pill, !isPublic && 'text-lake-warning')}>
            {isPublic ? (
              <Globe className="size-3" aria-hidden="true" />
            ) : (
              <Lock className="size-3" aria-hidden="true" />
            )}
            {isPublic ? t('clipping.public') : t('clipping.onlyMe')}
          </span>
        ) : null}
      </div>

      {reactions.length || comments || actions ? (
        <div className="text-lake-fg-muted flex flex-wrap items-center gap-1.5 text-xs">
          {reactions.length ? (
            <ul
              aria-label={t('clipping.reactions')}
              className="flex flex-wrap gap-1.5"
            >
              {reactions.map((reaction) => (
                <li
                  key={reaction.symbol}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-full border px-2 tabular-nums',
                    reaction.done
                      ? 'border-lake-accent/40 bg-lake-accent-soft text-lake-accent-text'
                      : 'border-lake-line'
                  )}
                >
                  <span aria-hidden="true">{reaction.symbol}</span>
                  <span className="sr-only">
                    {t('clipping.reactionCount', {
                      symbol: reaction.symbol,
                      count: reaction.count,
                    })}
                  </span>
                  <span aria-hidden="true">{reaction.count}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {comments ? (
            <span className="inline-flex h-6 items-center gap-1 px-1.5">
              <MessageSquare className="size-3.5" aria-hidden="true" />
              <span className="sr-only">
                {t('clipping.comments', { count: comments })}
              </span>
              <span aria-hidden="true" className="tabular-nums">
                {comments}
              </span>
            </span>
          ) : null}
          {actions ? (
            <span className="ml-auto flex items-center gap-1">{actions}</span>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export default HighlightCard
