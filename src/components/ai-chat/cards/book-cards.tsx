'use client'

import { ArrowUpRight, MessagesSquare, Star } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'

import { AskIcon, SearchIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/client'
import type { ChatBook, ChatToolOutput } from '@/lib/ai/chat-tools'
import { cn } from '@/lib/utils'

import { bookRef, useChatActions } from '../chat-actions'
import { localPath } from '../chat-client'
import { shortDate } from './card-utils'

/** A 2:3 cover, or a quiet typographic one when Wenqu has none. */
export function MiniCover({
  cover,
  title,
  className,
}: {
  cover: string | null
  title: string
  className?: string
}) {
  return cover ? (
    <img
      src={cover}
      alt=""
      loading="lazy"
      className={cn(
        'border-lake-line aspect-[2/3] shrink-0 rounded-sm border object-cover shadow-[inset_3px_0_0_rgb(0_0_0/0.2)]',
        className
      )}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        'border-lake-line bg-lake-surface-muted font-reading text-lake-fg-muted flex aspect-[2/3] shrink-0 items-end overflow-hidden rounded-sm border p-1.5 text-[0.5625rem] leading-tight',
        className
      )}
    >
      {title}
    </span>
  )
}

const action =
  'rounded-lake-control focus-visible:ring-lake-ring inline-flex h-8 items-center gap-1.5 px-2.5 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2'

/** get_book: the book with its facts and what to do next. */
export function BookCard({ book }: { book: ChatToolOutput<'get_book'> }) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const { ask, canAsk } = useChatActions()
  const href = localPath(book.url) as Route
  return (
    <article className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface flex gap-4 border p-4">
      <MiniCover cover={book.cover} title={book.title} className="w-20" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <Link
            href={href}
            className="font-reading text-lake-fg text-lg leading-snug font-semibold hover:underline"
          >
            {book.title}
          </Link>
          <p className="text-lake-fg-muted text-sm">
            {[book.author, book.press, book.pubdate]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <p className="text-lake-fg-subtle flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {book.rating ? (
            <span className="inline-flex items-center gap-1">
              <Star
                className="fill-marker-solid text-marker-solid size-3"
                aria-hidden="true"
              />
              {t('cards.rating', { rating: book.rating.toFixed(1) })}
            </span>
          ) : null}
          {book.clippingsCount ? (
            <span>{t('cards.highlights', { count: book.clippingsCount })}</span>
          ) : null}
          {book.startReadingAt ? (
            <span>
              {t('cards.readingSince', {
                date: shortDate(book.startReadingAt, i18n.language),
              })}
            </span>
          ) : null}
        </p>
        {book.summary ? (
          <p className="text-lake-fg-muted line-clamp-3 text-sm leading-relaxed">
            {book.summary}
          </p>
        ) : null}
        <div className="-ml-2.5 flex flex-wrap items-center gap-1 pt-1">
          {book.clippingsCount > 0 ? (
            <button
              type="button"
              disabled={!canAsk}
              onClick={() =>
                ask(
                  t('cards.summarizeAsk', { title: book.title }),
                  bookRef(book)
                )
              }
              className={cn(
                action,
                'text-lake-accent-text hover:bg-lake-accent-soft disabled:opacity-50'
              )}
            >
              <AskIcon className="size-3.5" aria-hidden="true" />
              {t('cards.summarize')}
            </button>
          ) : null}
          <Link
            href={href}
            className={cn(
              action,
              'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg'
            )}
          >
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
            {t('cards.openBook')}
          </Link>
          <Link
            href={`${href}?tab=discussion` as Route}
            className={cn(
              action,
              'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg'
            )}
          >
            <MessagesSquare className="size-3.5" aria-hidden="true" />
            {t('cards.comments', { count: book.commentCount })}
          </Link>
        </div>
      </div>
    </article>
  )
}

/** One book in a row of them: cover, title, count. */
function ShelfBook({ book, index }: { book: ChatBook; index: number }) {
  const { t } = useTranslation(undefined, 'chat')
  const { ask, canAsk } = useChatActions()
  return (
    <li
      className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong flex items-center gap-3 border p-3 transition-colors duration-200"
      style={{ '--i': index } as React.CSSProperties}
    >
      <MiniCover cover={book.cover} title={book.title} className="w-11" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link
          href={localPath(book.url) as Route}
          className="font-reading text-lake-fg truncate text-[0.9375rem] font-semibold hover:underline"
        >
          {book.title}
        </Link>
        <span className="text-lake-fg-muted truncate text-xs">
          {[book.author, t('cards.highlights', { count: book.clippingsCount })]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      <button
        type="button"
        disabled={!canAsk}
        aria-label={t('cards.askBook')}
        title={t('cards.askBook')}
        onClick={() =>
          ask(t('cards.askBookPrompt', { title: book.title }), bookRef(book))
        }
        className="text-lake-fg-subtle hover:text-lake-accent-text hover:bg-lake-accent-soft focus-visible:ring-lake-ring grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150 outline-none focus-visible:ring-2 disabled:opacity-50"
      >
        <AskIcon className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}

/** list_books: the reader's shelf. */
export function Shelf({ items }: { items: readonly ChatBook[] }) {
  if (items.length === 0) return null
  return (
    <ul className="@page-sm:grid-cols-2 grid gap-3">
      {items.map((book, i) => (
        <ShelfBook key={book.doubanId} book={book} index={i} />
      ))}
    </ul>
  )
}

/** recommend_books: what to read next, and why. */
export function BookPicks({
  output,
}: {
  output: ChatToolOutput<'recommend_books'>
}) {
  const { t } = useTranslation(undefined, 'chat')
  const { openClipping } = useChatActions()
  return (
    <ol className="flex flex-col gap-3">
      {output.picks.map((pick, i) => (
        <li
          key={`${pick.title}-${i}`}
          className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface flex gap-4 border p-4"
          style={{ '--i': i } as React.CSSProperties}
        >
          <MiniCover cover={pick.cover} title={pick.title} className="w-14" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-reading text-lake-fg text-base font-semibold">
                {pick.title}
              </span>
              {pick.author ? (
                <span className="text-lake-fg-muted text-sm">
                  {pick.author}
                </span>
              ) : null}
              {pick.rating ? (
                <span className="text-lake-fg-subtle inline-flex items-center gap-1 text-xs">
                  <Star
                    className="fill-marker-solid text-marker-solid size-3"
                    aria-hidden="true"
                  />
                  {pick.rating.toFixed(1)}
                </span>
              ) : null}
            </div>
            <p className="text-lake-fg-muted text-sm leading-relaxed">
              {pick.reason}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
              {pick.becauseOf ? (
                <button
                  type="button"
                  onClick={() => openClipping(pick.becauseOf!)}
                  className="text-lake-fg-subtle hover:text-lake-fg focus-visible:ring-lake-ring max-w-full truncate rounded text-left outline-none focus-visible:ring-2"
                >
                  {t('cards.pickBecause')}:{' '}
                  <span className="font-reading marker">
                    {pick.becauseOf.content.slice(0, 60)}
                    {pick.becauseOf.content.length > 60 ? '…' : ''}
                  </span>
                </button>
              ) : null}
              <a
                href={`https://search.douban.com/book/subject_search?search_text=${encodeURIComponent(pick.title)}`}
                target="_blank"
                rel="noreferrer"
                className="text-lake-accent-text inline-flex items-center gap-1 hover:underline"
              >
                <SearchIcon className="size-3" aria-hidden="true" />
                {t('cards.pickSearch')}
              </a>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}
