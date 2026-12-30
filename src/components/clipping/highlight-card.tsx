'use client'

import Badge from '@annatarhe/lake-ui/badge'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'

import { CommentIcon, LockIcon, NoteIcon } from '@/components/icons'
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

/** Everything the card can show besides the passage; a `HighlightItem` is one. */
export type HighlightCardExtras = Omit<ClippingExtras, 'id'>

type HighlightCardProps = {
  clipping: HighlightCardClipping
  /** Source, Kindle note, reactions and comments, once they have loaded. */
  extras?: HighlightCardExtras | null
  /** The owner's view: say who can see the highlight. */
  showVisibility?: boolean
  /** The highlight's own page; the passage and the comment count link there. */
  href?: Route
  /**
   * `panel` is a card of its own (grids), `row` a line in a list, `plain`
   * no frame at all (inside a dialog).
   */
  frame?: 'panel' | 'row' | 'plain'
  /** Beside the passage on the right, e.g. the book it comes from. */
  aside?: React.ReactNode
  /** Buttons at the end of the footer, e.g. Share and Ask. */
  actions?: React.ReactNode
  /** Draw the highlighter under the passage as it arrives. */
  marker?: boolean
  size?: 'md' | 'lg'
  /** Shorten long passages; the highlight's page shows them whole. */
  clamp?: boolean
  /** The reader's time zone, so dates agree with month headers. */
  timeZone?: string
  /** Position in a list, for the staggered arrival. */
  index?: number
  className?: string
}

const frames = {
  panel:
    'rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong ease-soft border p-4 transition-colors duration-200 @page-md:p-5',
  row: 'border-lake-line border-b py-6 last:border-b-0',
  plain: '',
}

/**
 * One highlight, the same everywhere (the book page, the highlights page and
 * the chat's highlight dialog): the passage, the reader's own Kindle note,
 * where it is in the book and where it came from, who may see it, and what
 * other readers did with it.
 */
function HighlightCard(props: HighlightCardProps) {
  const {
    clipping,
    extras,
    showVisibility = false,
    href,
    frame = 'plain',
    aside,
    actions,
    marker = false,
    size = 'md',
    clamp = false,
    timeZone,
    index,
    className,
  } = props
  const { t, i18n } = useTranslation(undefined, 'common')
  const text = splitClippingLines(clipping.content).join('\n')
  const date = formatDate(clipping.createdAt, i18n.language, 'medium', timeZone)
  const source =
    extras && extras.source !== 'unknown'
      ? t(`clipping.source.${extras.source}`)
      : null
  const isPublic = clipping.visible !== false
  const reactions = extras?.reactions ?? []
  const comments = extras?.comments ?? 0

  const passage = (
    <span
      className={cn(marker && 'marker-sweep')}
      style={marker ? ({ '--i': 2 } as React.CSSProperties) : undefined}
    >
      {text}
    </span>
  )

  const commentCount = (
    <>
      <CommentIcon className="size-3.5" aria-hidden="true" />
      <span className="sr-only">
        {t('clipping.comments', { count: comments })}
      </span>
      <span aria-hidden="true" className="tabular-nums">
        {comments}
      </span>
    </>
  )

  const body = (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <blockquote
        className={cn(
          'font-reading text-lake-fg text-pretty whitespace-pre-line',
          size === 'lg' ? 'type-quote-lg' : 'type-quote',
          clamp && (size === 'lg' ? 'line-clamp-[14]' : 'line-clamp-[12]')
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
          <NoteIcon
            className="text-lake-fg-subtle mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 whitespace-pre-line">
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
        {date && clipping.createdAt ? (
          <time dateTime={clipping.createdAt}>{date}</time>
        ) : null}
        {source ? (
          <Badge tone="neutral" variant="outline" size="sm">
            {source}
          </Badge>
        ) : null}
        {showVisibility ? (
          <Badge
            tone={isPublic ? 'neutral' : 'warning'}
            variant="outline"
            size="sm"
            icon={
              isPublic ? (
                <LockIcon open className="size-3" aria-hidden="true" />
              ) : (
                <LockIcon className="size-3" aria-hidden="true" />
              )
            }
          >
            {isPublic ? t('clipping.public') : t('clipping.onlyMe')}
          </Badge>
        ) : null}
      </div>
    </div>
  )

  return (
    <article
      className={cn(
        'flex flex-col gap-3',
        frames[frame],
        index !== undefined && 'motion-rise',
        className
      )}
      style={
        index !== undefined
          ? ({ '--i': Math.min(index, 8) } as React.CSSProperties)
          : undefined
      }
    >
      {aside ? (
        <div className="flex gap-3.5">
          {body}
          <div className="shrink-0 self-start">{aside}</div>
        </div>
      ) : (
        body
      )}

      {reactions.length || comments || actions ? (
        <footer className="text-lake-fg-muted mt-auto flex flex-wrap items-center gap-1.5 text-xs">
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
                    reaction.mine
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
            href ? (
              <Link
                href={href}
                className="hover:text-lake-fg focus-visible:ring-lake-ring inline-flex h-6 items-center gap-1 rounded-md px-1.5 transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                {commentCount}
              </Link>
            ) : (
              <span className="inline-flex h-6 items-center gap-1 px-1.5">
                {commentCount}
              </span>
            )
          ) : null}
          {actions ? (
            <span className="ml-auto flex items-center gap-1">{actions}</span>
          ) : null}
        </footer>
      ) : null}
    </article>
  )
}

export default HighlightCard
