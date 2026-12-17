'use client'

import Badge from '@annatarhe/lake-ui/badge'
import IconButton from '@annatarhe/lake-ui/icon-button'
import { Globe, Lock, MessageSquare, NotebookPen, Share2 } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'

import { splitClippingLines } from '@/components/clipping/clipping-text'
import { useTranslation } from '@/i18n/client'
import type { HighlightItem } from '@/lib/highlights'
import { toHtmlLang } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { WenquBook } from '@/services/wenqu'

import MiniCover from './mini-cover'

type HighlightCardProps = {
  item: HighlightItem
  href: Route
  /** Wenqu's record for the book, once it has loaded. */
  book?: WenquBook | null
  /** The owner sees whether each highlight is public. */
  showVisibility?: boolean
  /** The reader's time zone, so dates agree with the month headers. */
  timeZone: string
  /** `list` sets the quote larger, for one column. */
  layout?: 'grid' | 'list'
  /** Tapping the cover narrows the page to this book. */
  onPickBook?: (bookId: string) => void
  onShare?: (item: HighlightItem) => void
  className?: string
  style?: React.CSSProperties
}

const hasBook = (bookId: string) => bookId !== '' && bookId !== '0'

/**
 * One highlight: the quote, the reader's Kindle note, where and when, its
 * source and visibility, reactions and comments, and the book on the right.
 */
function HighlightCard(props: HighlightCardProps) {
  const {
    item,
    href,
    book,
    showVisibility = false,
    timeZone,
    layout = 'grid',
    onPickBook,
    onShare,
    className,
    style,
  } = props
  const { t, i18n } = useTranslation(undefined, 'library')

  const lines = splitClippingLines(item.content)
  const title = book?.title || item.title || t('highlights.card.untitled')
  const date = new Intl.DateTimeFormat(toHtmlLang(i18n.language), {
    dateStyle: 'medium',
    timeZone,
  }).format(new Date(item.createdAt))
  const showCover = hasBook(item.bookId)

  return (
    <article
      className={cn(
        'group rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong ease-soft flex flex-col border p-4 pb-2.5 transition-colors duration-200',
        className
      )}
      style={style}
    >
      <div className="flex gap-3.5">
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            className="rounded-lake-control focus-visible:ring-lake-ring block outline-none focus-visible:ring-2"
          >
            <blockquote
              className={cn(
                'text-lake-fg whitespace-pre-line',
                layout === 'list'
                  ? 'type-quote-lg line-clamp-[14]'
                  : 'type-quote line-clamp-[12]'
              )}
            >
              {lines.join('\n')}
            </blockquote>
          </Link>
          {item.note ? (
            <div className="bg-lake-surface-muted rounded-lake-control mt-2.5 flex gap-2 px-2.5 py-2 text-sm">
              <NotebookPen
                className="text-lake-fg-subtle mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <p className="text-lake-fg min-w-0 whitespace-pre-line">
                <span className="text-lake-fg-subtle">
                  {t('highlights.card.note')} ·{' '}
                </span>
                {item.note}
              </p>
            </div>
          ) : null}
          <div className="type-meta mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {item.pageAt ? (
              <>
                <span>{item.pageAt}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : null}
            <time dateTime={item.createdAt}>{date}</time>
            <Badge tone="neutral" variant="outline" size="sm">
              {t(`highlights.card.source.${item.source}`)}
            </Badge>
            {showVisibility ? (
              <Badge
                tone={item.visible ? 'neutral' : 'warning'}
                variant="outline"
                size="sm"
                icon={
                  item.visible ? (
                    <Globe className="size-3" aria-hidden="true" />
                  ) : (
                    <Lock className="size-3" aria-hidden="true" />
                  )
                }
              >
                {item.visible
                  ? t('highlights.card.public')
                  : t('highlights.card.private')}
              </Badge>
            ) : null}
          </div>
        </div>
        {showCover ? (
          <button
            type="button"
            onClick={() => onPickBook?.(item.bookId)}
            title={t('highlights.card.showBook', { title })}
            aria-label={t('highlights.card.showBook', { title })}
            className="rounded-lake-control focus-visible:ring-lake-ring flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1.5 self-start outline-none focus-visible:ring-2"
          >
            <MiniCover book={book} title={title} className="w-[52px]" />
            <span className="text-lake-fg-muted line-clamp-2 w-16 text-center text-[11px] leading-tight">
              {title}
            </span>
          </button>
        ) : null}
      </div>
      <footer className="text-lake-fg-muted mt-auto flex flex-wrap items-center gap-1.5 pt-2.5 text-xs">
        {item.reactions.map((reaction) => (
          <span
            key={reaction.symbol}
            title={t('highlights.card.reacted', {
              count: reaction.count,
              symbol: reaction.symbol,
            })}
            className={cn(
              'border-lake-line inline-flex h-6 items-center gap-1 rounded-full border px-2 tabular-nums',
              reaction.mine && 'bg-lake-accent-soft text-lake-accent-text'
            )}
          >
            <span aria-hidden="true">{reaction.symbol}</span>
            {reaction.count}
          </span>
        ))}
        <Link
          href={href}
          className="hover:text-lake-fg focus-visible:ring-lake-ring inline-flex h-6 items-center gap-1 rounded-md px-1.5 tabular-nums transition-colors duration-150 outline-none focus-visible:ring-2"
          aria-label={t('highlights.card.comments', { count: item.comments })}
        >
          <MessageSquare className="size-3.5" aria-hidden="true" />
          {item.comments}
        </Link>
        <span className="flex-1" />
        {onShare && book ? (
          <IconButton
            variant="ghost"
            size="sm"
            label={t('highlights.card.share')}
            icon={<Share2 className="size-4" />}
            onClick={() => onShare(item)}
          />
        ) : null}
      </footer>
    </article>
  )
}

export default HighlightCard
