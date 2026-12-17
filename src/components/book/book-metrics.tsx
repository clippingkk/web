import type React from 'react'

import { getTranslation } from '@/i18n'
import { cn } from '@/lib/utils'
import type { BookInsights } from '@/server/books/insights'

type BookMetricsProps = {
  insights: BookInsights
  clippingsCount: number
  isOwner: boolean
  ownerName: string
}

const card =
  'rounded-lake-panel border-lake-line bg-lake-surface motion-rise flex min-w-0 flex-col gap-0.5 border px-4 py-3'
const label = 'type-eyebrow text-lake-fg-subtle'
const figure =
  'font-reading text-lake-fg text-[1.625rem] leading-tight font-semibold tabular-nums'

function monthNames(language: string) {
  const format = new Intl.DateTimeFormat(language, {
    month: 'short',
    timeZone: 'UTC',
  })
  return Array.from({ length: 12 }, (_, m) =>
    format.format(new Date(Date.UTC(2026, m, 1)))
  )
}

function shortDate(iso: string, language: string, withYear: boolean) {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(iso))
}

/**
 * Four small cards under a book's header: how many highlights, how long the
 * reading took, how many readers share the book, and the year by month.
 */
async function BookMetrics({
  insights,
  clippingsCount,
  isOwner,
  ownerName,
}: BookMetricsProps) {
  const { t, i18n } = await getTranslation(undefined, 'library')
  const lng = i18n.language
  const months = monthNames(lng)
  const most = Math.max(1, ...insights.months)
  const { firstAt, lastAt, year } = insights
  const sameYear =
    firstAt && lastAt
      ? new Date(firstAt).getUTCFullYear() === new Date(lastAt).getUTCFullYear()
      : true
  const range =
    firstAt && lastAt
      ? `${shortDate(firstAt, lng, !sameYear)} – ${shortDate(lastAt, lng, true)}`
      : null

  return (
    <section
      aria-label={t('book.metrics.label')}
      className="flex flex-col gap-3"
    >
      <div className="@container">
        <div className="grid grid-cols-2 gap-3 @[27rem]:grid-cols-3">
          <div className={card} style={{ '--i': 1 } as React.CSSProperties}>
            <span className={label}>{t('book.metrics.highlights')}</span>
            <span className={figure}>{clippingsCount}</span>
            <span className="text-lake-fg-muted text-xs">
              {isOwner
                ? t('book.metrics.inYourCopy')
                : t('book.metrics.inTheirCopy', { name: ownerName })}
            </span>
          </div>

          <div className={card} style={{ '--i': 2 } as React.CSSProperties}>
            <span className={label}>{t('book.metrics.readingTime')}</span>
            <span className="flex items-baseline gap-1.5">
              <span className={figure}>{insights.spanDays}</span>
              <span className="text-lake-fg-muted text-sm">
                {t('book.metrics.days', { count: insights.spanDays })}
              </span>
            </span>
            {range ? (
              <span className="text-lake-fg-muted truncate text-xs">
                {range}
              </span>
            ) : null}
            {year !== null ? (
              <span className="mt-2 flex gap-0.5">
                <span className="sr-only">
                  {t('book.metrics.monthsRead', { year })}:{' '}
                  {insights.months
                    .flatMap((count, m) => (count ? [months[m]] : []))
                    .join(', ')}
                </span>
                {insights.months.map((count, m) => (
                  <span
                    key={months[m]}
                    aria-hidden="true"
                    title={months[m]}
                    className={cn(
                      'h-1 flex-1 rounded-full',
                      count ? 'bg-marker-solid' : 'bg-lake-line'
                    )}
                  />
                ))}
              </span>
            ) : null}
          </div>

          <div
            className={cn(card, 'col-span-2 @[27rem]:col-span-1')}
            style={{ '--i': 3 } as React.CSSProperties}
          >
            <span className={label}>{t('book.metrics.readers')}</span>
            <span className={figure}>{insights.readers}</span>
            <span className="text-lake-fg-muted text-xs">
              {t('book.metrics.readersOn')}
            </span>
          </div>
        </div>
      </div>

      {year !== null ? (
        <div
          className={cn(card, 'gap-2')}
          style={{ '--i': 4 } as React.CSSProperties}
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className={label}>{t('book.metrics.byMonth')}</span>
            <span className="text-lake-fg-muted text-xs">
              {months[0]}–{months[11]} {year}
            </span>
          </span>
          <ol
            aria-label={t('book.metrics.byMonthLabel', { year })}
            className="flex h-12 items-end gap-1"
          >
            {insights.months.map((count, m) => (
              <li
                key={months[m]}
                title={t('book.metrics.monthCount', {
                  month: months[m],
                  count,
                })}
                className={cn(
                  'motion-grow min-h-0.5 flex-1 rounded-sm',
                  count ? 'bg-marker-solid' : 'bg-lake-line-strong'
                )}
                style={
                  {
                    height: `${Math.max(4, Math.round((count / most) * 100))}%`,
                    '--i': m,
                  } as React.CSSProperties
                }
              >
                <span className="sr-only">
                  {t('book.metrics.monthCount', { month: months[m], count })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}

export default BookMetrics
