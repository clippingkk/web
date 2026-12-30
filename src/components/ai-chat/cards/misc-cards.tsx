'use client'

import Avatar from '@annatarhe/lake-ui/avatar'
import { Play } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'

import { StatsIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/client'
import type { ChatReader, ChatToolOutput } from '@/lib/ai/chat-tools'
import { resolveMediaUrl } from '@/utils/image'

import { localPath } from '../chat-client'
import { MiniCover } from './book-cards'
import { longDate } from './card-utils'

/** find_readers: other readers of the same book. */
export function ReaderList({ items }: { items: readonly ChatReader[] }) {
  const { t } = useTranslation(undefined, 'chat')
  if (items.length === 0) return null
  return (
    <ul className="@page-sm:grid-cols-2 grid gap-2">
      {items.map((reader, i) => (
        <li
          key={reader.id}
          className="motion-rise"
          style={{ '--i': i } as React.CSSProperties}
        >
          <Link
            href={localPath(reader.url) as Route}
            className="rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong focus-visible:ring-lake-ring flex items-center gap-3 border p-3 transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Avatar
              src={reader.avatar ? resolveMediaUrl(reader.avatar) : null}
              name={reader.name}
              size="md"
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-lake-fg truncate text-sm font-medium">
                {reader.name}
              </span>
              <span className="text-lake-fg-subtle text-xs">
                {t('cards.publicHighlights', { count: reader.publicCount })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** get_reading_stats: highlights per month, day or year, as bars. */
export function StatsCard({
  output,
}: {
  output: ChatToolOutput<'get_reading_stats'>
}) {
  const { t } = useTranslation(undefined, 'chat')
  const max = Math.max(1, ...output.buckets.map((b) => b.count))
  if (output.buckets.length === 0) return null
  const title =
    output.year === null
      ? t('cards.statsTitleAll')
      : t('cards.statsTitle', { year: output.year })
  return (
    <figure className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface flex flex-col gap-4 border p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-lake-fg inline-flex items-center gap-2 text-sm font-medium">
          <StatsIcon className="size-4 self-center" />
          {title}
        </span>
        <span className="text-lake-fg-subtle text-xs">
          {t('cards.statsTotal', { count: output.total })}
        </span>
      </figcaption>
      <ol className="flex h-32 items-end gap-[3px]" aria-label={title}>
        {output.buckets.map((bucket, i) => (
          <li
            key={bucket.label}
            className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
          >
            <span
              className="bg-lake-accent-text/80 group-hover:bg-lake-accent-text motion-rise block w-full rounded-t-[2px] transition-colors duration-150"
              style={
                {
                  height: `${Math.max(bucket.count ? 4 : 0, (bucket.count / max) * 100)}%`,
                  '--i': Math.min(i, 12) / 3,
                } as React.CSSProperties
              }
            />
            <span className="sr-only">
              {bucket.label}: {bucket.count}
            </span>
            <span
              aria-hidden="true"
              className="bg-lake-surface-raised text-lake-fg shadow-lake-overlay pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded px-1.5 py-0.5 text-[0.6875rem] whitespace-nowrap group-hover:block"
            >
              {bucket.label} · {bucket.count}
            </span>
          </li>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="text-lake-fg-subtle flex justify-between text-[0.6875rem]"
      >
        <span>{output.buckets[0]?.label}</span>
        <span>{output.buckets.at(-1)?.label}</span>
      </div>
    </figure>
  )
}

/** get_yearly_report: the year at a glance, with the way into Wrapped. */
export function YearCard({
  output,
}: {
  output: ChatToolOutput<'get_yearly_report'>
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  return (
    <article className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface flex flex-col gap-4 border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="type-eyebrow text-lake-fg-subtle">
            {t('cards.yearTitle', { year: output.year })}
          </p>
          <p className="font-reading text-lake-fg text-2xl font-semibold">
            {t('cards.yearHighlights', { count: output.highlights })}
            <span className="text-lake-fg-muted font-normal">
              {' · '}
              {t('cards.yearBooks', { count: output.books })}
            </span>
          </p>
          {output.busiestDay ? (
            <p className="text-lake-fg-muted text-sm">
              {t('cards.busiestDay', {
                date: longDate(output.busiestDay.date, i18n.language),
                count: output.busiestDay.count,
              })}
            </p>
          ) : null}
        </div>
        {output.highlights > 0 ? (
          <Link
            href={localPath(output.wrappedUrl) as Route}
            className="bg-lake-accent text-lake-accent-fg hover:bg-lake-accent-hover focus-visible:ring-lake-ring rounded-lake-control inline-flex h-9 items-center gap-2 px-3.5 text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            <Play className="size-3.5 fill-current" aria-hidden="true" />
            {t('cards.playWrapped')}
          </Link>
        ) : null}
      </div>
      {output.topBooks.length > 0 ? (
        <ul className="flex gap-3 overflow-x-auto pb-1">
          {output.topBooks.slice(0, 6).map((book) => (
            <li key={book.doubanId} className="w-16 shrink-0">
              <Link
                href={localPath(book.url) as Route}
                title={book.title}
                className="flex flex-col gap-1.5"
              >
                <MiniCover
                  cover={book.cover}
                  title={book.title}
                  className="w-16"
                />
                <span className="text-lake-fg-muted line-clamp-2 text-[0.6875rem] leading-tight">
                  {book.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}
