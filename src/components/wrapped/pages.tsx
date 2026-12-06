'use client'

import { ArrowUpRight, Shuffle } from 'lucide-react'
import Link from 'next/link'
import { useState, type CSSProperties, type RefObject } from 'react'

import BookCover from '@/components/book/book-cover'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'
import type { WrappedBookView, WrappedView } from '@/lib/wrapped/view'
import { clippingHref } from '@/utils/profile.utils'

import { peakIndex, type WrappedFormat } from './format'
import { Bars, CountUp, eyebrowClass, rise, titleClass } from './parts'

// Names and titles go through React, which escapes them already.
const raw = { interpolation: { escapeValue: false } } as const

export type PageProps = {
  view: WrappedView
  format: WrappedFormat
}

/** Big figures shrink as they gain digits, so 12,345 still fits the page. */
function figureSize(text: string, sizes: [string, string, string, string]) {
  if (text.length <= 3) return sizes[0]
  if (text.length <= 5) return sizes[1]
  if (text.length <= 7) return sizes[2]
  return sizes[3]
}

export function CoverPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.cover.eyebrow')}</p>
      <div
        className="wr-slab self-start bg-(--wr-mark) text-(--wr-on-mark)"
        style={{
          marginLeft: 'calc(var(--u) * -24)',
          padding:
            'calc(var(--u) * 4) calc(var(--u) * 28) calc(var(--u) * 14) calc(var(--u) * 24)',
        }}
      >
        <p className="font-reading wr-text-136 leading-none font-bold tracking-[-0.04em] tabular-nums">
          {view.year}
        </p>
      </div>
      <p {...rise(3, 'font-reading wr-text-26 leading-[1.4] font-semibold')}>
        {t('wrapped.cover.lead', {
          name: view.owner.name,
          passages: t('wrapped.count.passages', {
            count: view.highlights,
            formatted: format.number(view.highlights),
          }),
          books: t('wrapped.count.books', {
            count: view.booksCount,
            formatted: format.number(view.booksCount),
          }),
          ...raw,
        })}
      </p>
      {view.isOwner ? null : (
        <p {...rise(4, 'wr-text-13 text-(--wr-muted)')}>
          {t('wrapped.cover.publicOnly')}
        </p>
      )}
    </>
  )
}

export function NumbersPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const { previous, history } = view
  const change = previous ? view.highlights / previous.count - 1 : 0
  const rows: [string, string][] = [
    [
      format.number(view.booksCount),
      t('wrapped.numbers.books', { count: view.booksCount }),
    ],
    [
      format.number(view.activeDays),
      t('wrapped.numbers.days', { count: view.activeDays }),
    ],
  ]
  if (previous && Math.abs(change) >= 0.005)
    rows.push([
      `${change > 0 ? '+' : '−'}${format.percent(Math.abs(change))}`,
      t(change > 0 ? 'wrapped.numbers.more' : 'wrapped.numbers.fewer', {
        year: previous.year,
      }),
    ])
  const years = history.slice(-12)
  const total = format.number(view.highlights)

  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.numbers.eyebrow')}</p>
      <div {...rise(1)}>
        <p
          className={cn(
            'wr-stroke font-reading leading-[0.95] font-bold tracking-[-0.04em]',
            figureSize(total, [
              'wr-text-164',
              'wr-text-116',
              'wr-text-88',
              'wr-text-68',
            ])
          )}
        >
          <CountUp value={view.highlights} format={format.number} />
        </p>
        <p className="font-reading wr-text-36 wr-mt-8 leading-[1.1] font-semibold">
          {t('wrapped.numbers.unit', { count: view.highlights })}
        </p>
      </div>
      <dl {...rise(2, 'border-b border-(--wr-line)')}>
        {rows.map(([value, label]) => (
          <div
            key={label}
            className="wr-gap-12 wr-py-12 flex items-baseline border-t border-(--wr-line)"
          >
            <dd className="font-reading wr-text-28 min-w-[calc(var(--u)*64)] font-bold tabular-nums">
              {value}
            </dd>
            <dt className="wr-text-15 text-(--wr-muted)">{label}</dt>
          </div>
        ))}
      </dl>
      {years.length > 1 ? (
        <div {...rise(3, 'wr-gap-8 flex flex-col')}>
          <Bars
            values={years.map((entry) => entry.count)}
            peak={years.findIndex((entry) => entry.year === view.year)}
            summary={t('wrapped.numbers.chart', {
              from: years[0].year,
              to: years[years.length - 1].year,
            })}
            className="wr-gap-6 wr-h-64"
          />
          <div className="wr-text-12 flex justify-between text-(--wr-muted) tabular-nums">
            <span>{years[0].year}</span>
            <span>
              {t('wrapped.numbers.since', {
                count: view.allTime,
                formatted: format.number(view.allTime),
                year: history[0].year,
              })}
            </span>
            <span>{years[years.length - 1].year}</span>
          </div>
        </div>
      ) : null}
    </>
  )
}

export function RhythmPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const { months } = view
  const top = peakIndex(months)
  const second = peakIndex(months.map((value, i) => (i === top ? -1 : value)))
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.rhythm.eyebrow')}</p>
      <h2 {...rise(1, titleClass)}>
        {t('wrapped.rhythm.title', { month: format.monthLong(top) })}
      </h2>
      <p {...rise(2, 'wr-text-17 leading-normal')}>
        {t('wrapped.rhythm.lead', {
          count: months[top],
          formatted: format.number(months[top]),
          share: format.percent(months[top] / Math.max(1, view.highlights)),
        })}
      </p>
      <Bars
        values={months}
        labels={months.map((_, i) => format.monthNarrow(i))}
        summary={months
          .map((value, i) => `${format.monthLong(i)} ${format.number(value)}`)
          .join(', ')}
        className="wr-gap-6 wr-h-240"
      />
      {months[second] > 0 ? (
        <p {...rise(4, 'wr-text-15 leading-normal')}>
          {t('wrapped.rhythm.then', {
            month: format.monthLong(second),
            count: months[second],
            formatted: format.number(months[second]),
          })}
        </p>
      ) : null}
    </>
  )
}

function bookMeta(book: WrappedBookView) {
  return [book.press, book.publishedYear].filter(Boolean).join(' · ')
}

export function BookPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const book = view.topBooks[0]
  const share = format.percent(book.count / Math.max(1, view.highlights))
  const facts = [
    book.rating > 0
      ? t('wrapped.book.rating', { rating: format.rating(book.rating) })
      : '',
    book.pages > 0
      ? t('wrapped.book.pages', {
          count: book.pages,
          formatted: format.number(book.pages),
        })
      : '',
  ].filter(Boolean)
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.book.eyebrow')}</p>
      <div
        className="wr-tilt wr-w-164 self-start"
        style={{
          margin: 'calc(var(--u) * 6) 0 calc(var(--u) * 6) calc(var(--u) * 8)',
        }}
      >
        <BookCover book={book.cover} title={book.name} author={book.author} />
      </div>
      <div {...rise(2)}>
        <h2
          className={cn(
            'font-reading line-clamp-3 leading-[1.18] font-bold text-balance',
            book.name.length > 28
              ? 'wr-text-26'
              : book.name.length > 12
                ? 'wr-text-34'
                : 'wr-text-44'
          )}
        >
          {book.name}
        </h2>
        {book.author ? (
          <p className="font-reading wr-text-18 wr-mt-6 text-(--wr-muted)">
            {book.author}
          </p>
        ) : null}
        {bookMeta(book) || facts.length ? (
          <p className="wr-text-13 wr-mt-6 text-(--wr-muted)">
            {[bookMeta(book), ...facts].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </div>
      <div
        {...rise(
          3,
          'wr-gap-20 wr-pt-16 flex items-end border-t-2 border-(--wr-fg)'
        )}
      >
        <p className="font-reading wr-text-76 leading-[0.9] font-bold tracking-[-0.03em]">
          <CountUp value={book.count} format={format.number} />
        </p>
        <p className="wr-text-15 leading-[1.45]">
          {book.firstDay === book.lastDay
            ? t('wrapped.book.oneDay', {
                count: book.count,
                day: format.day(book.firstDay),
                share,
              })
            : t('wrapped.book.span', {
                count: book.count,
                from: format.day(book.firstDay),
                to: format.day(book.lastDay),
                share,
              })}
        </p>
      </div>
    </>
  )
}

export function TopPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const books = view.topBooks
  const rest = view.booksCount - books.length
  const max = Math.max(1, books[0]?.count ?? 1)
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.top.eyebrow')}</p>
      <h2 {...rise(1, titleClass)}>{t('wrapped.top.title')}</h2>
      <ol className="border-b border-(--wr-line)">
        {books.map((book, index) => (
          <li
            key={book.key}
            {...rise(
              index + 2,
              'wr-gap-14 wr-py-12 flex items-center border-t border-(--wr-line)'
            )}
          >
            <span className="font-reading wr-text-26 wr-w-22 shrink-0 font-bold text-(--wr-muted)">
              {index + 1}
            </span>
            <div className="wr-w-38 shrink-0">
              <BookCover
                book={book.cover}
                title={book.name}
                className="rounded-[calc(var(--u)*3)] [&_p]:hidden"
              />
            </div>
            <div className="wr-gap-6 flex min-w-0 flex-1 flex-col">
              <span className="font-reading wr-text-18 truncate leading-[1.2] font-semibold">
                {book.name}
              </span>
              {book.author ? (
                <span className="wr-text-13 truncate text-(--wr-muted)">
                  {book.author}
                </span>
              ) : null}
              <span
                aria-hidden="true"
                className="wr-grow-x block h-[calc(var(--u)*4)] rounded-full bg-(--wr-peak)"
                style={
                  {
                    '--i': index,
                    width: `${Math.max(3, (book.count / max) * 100)}%`,
                  } as CSSProperties
                }
              />
            </div>
            <span className="font-reading wr-text-22 font-bold tabular-nums">
              {format.number(book.count)}
            </span>
          </li>
        ))}
      </ol>
      {rest > 0 ? (
        <p {...rise(books.length + 2, 'wr-text-15 text-(--wr-muted)')}>
          {t('wrapped.top.more', {
            count: rest,
            formatted: format.number(rest),
          })}
        </p>
      ) : null}
    </>
  )
}

type Fact = { label: string; value: string; detail: string; long?: boolean }

/** What Wenqu knows about the year's books, beyond the highlights. */
export function ShelfPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const { shelf } = view
  const facts: Fact[] = []
  if (shelf.author)
    facts.push({
      label: t('wrapped.shelf.author'),
      value: shelf.author.name,
      long: true,
      detail: t('wrapped.shelf.authorDetail', {
        highlights: t('wrapped.count.highlights', {
          count: shelf.author.highlights,
          formatted: format.number(shelf.author.highlights),
        }),
        books: t('wrapped.count.books', {
          count: shelf.author.books,
          formatted: format.number(shelf.author.books),
        }),
      }),
    })
  if (shelf.pages)
    facts.push({
      label: t('wrapped.shelf.pages'),
      value: format.number(shelf.pages.total),
      detail: t('wrapped.shelf.pagesDetail', {
        title: shelf.pages.longest.title,
        formatted: format.number(shelf.pages.longest.pages),
        ...raw,
      }),
    })
  if (shelf.rating)
    facts.push({
      label: t('wrapped.shelf.rating'),
      value: format.rating(shelf.rating.average),
      detail: t('wrapped.shelf.ratingDetail', {
        title: shelf.rating.top.title,
        rating: format.rating(shelf.rating.top.rating),
        ...raw,
      }),
    })
  if (shelf.published)
    facts.push({
      label: t('wrapped.shelf.published'),
      value:
        shelf.published.oldest.year === shelf.published.newest.year
          ? String(shelf.published.newest.year)
          : `${shelf.published.oldest.year}–${shelf.published.newest.year}`,
      detail: t('wrapped.shelf.publishedDetail', {
        title: shelf.published.oldest.title,
        ...raw,
      }),
    })

  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.shelf.eyebrow')}</p>
      <h2 {...rise(1, titleClass)}>{t('wrapped.shelf.title')}</h2>
      <dl className="wr-gap-12 grid grid-cols-2">
        {facts.map((fact, index) => (
          <div
            key={fact.label}
            {...rise(
              index + 2,
              cn(
                'wr-gap-6 wr-p-14 wr-rounded-12 flex min-w-0 flex-col border border-(--wr-line)',
                facts.length % 2 === 1 && index === 0 && 'col-span-2'
              )
            )}
          >
            <dt className="wr-text-11 font-semibold tracking-[0.06em] text-(--wr-muted) uppercase">
              {fact.label}
            </dt>
            <dd
              className={cn(
                'font-reading leading-[1.15] font-bold tabular-nums',
                fact.long
                  ? 'wr-text-22 line-clamp-2'
                  : fact.value.length > 6
                    ? 'wr-text-28'
                    : 'wr-text-38'
              )}
            >
              {fact.value}
            </dd>
            <dd className="wr-text-13 line-clamp-2 leading-[1.4] text-(--wr-muted)">
              {fact.detail}
            </dd>
          </div>
        ))}
      </dl>
      {shelf.tags.length > 0 ? (
        <div {...rise(facts.length + 2, 'wr-gap-10 flex flex-col')}>
          <p className="wr-text-11 font-semibold tracking-[0.06em] text-(--wr-muted) uppercase">
            {t('wrapped.shelf.tags')}
          </p>
          <ul className="wr-gap-8 flex flex-wrap">
            {shelf.tags.map((tag) => (
              <li
                key={tag}
                className="wr-text-14 wr-px-12 wr-py-6 rounded-full border border-(--wr-line) font-medium"
              >
                {tag}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

export function HabitsPage({ view, format }: PageProps) {
  const { t } = useTranslation(undefined, 'report')
  const { weekdays, streak, busiestDay } = view
  const top = peakIndex(weekdays)
  const cards: [string, string, string][] = []
  if (streak)
    cards.push([
      t('wrapped.habits.streak'),
      t('wrapped.habits.streakValue', {
        count: streak.days,
        formatted: format.number(streak.days),
      }),
      streak.days > 1
        ? t('wrapped.habits.streakRange', {
            from: format.day(streak.from),
            to: format.day(streak.to),
          })
        : format.day(streak.from),
    ])
  if (busiestDay)
    cards.push([
      t('wrapped.habits.busiest'),
      format.number(busiestDay.count),
      t('wrapped.habits.busiestDetail', {
        count: busiestDay.books,
        day: format.day(busiestDay.date),
      }),
    ])
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.habits.eyebrow')}</p>
      <h2 {...rise(1, titleClass)}>
        {t('wrapped.habits.title', { weekday: format.weekdayLong(top) })}
      </h2>
      <Bars
        values={weekdays}
        labels={weekdays.map((_, i) => format.weekdayShort(i))}
        showValues
        format={format.number}
        summary={weekdays
          .map((value, i) => `${format.weekdayLong(i)} ${format.number(value)}`)
          .join(', ')}
        className="wr-gap-8 wr-h-184"
      />
      <dl className="wr-gap-12 flex">
        {cards.map(([label, value, detail], index) => (
          <div
            key={label}
            {...rise(
              index + 3,
              'wr-gap-6 wr-p-16 wr-rounded-12 flex min-w-0 flex-1 flex-col border border-(--wr-line)'
            )}
          >
            <dt className="wr-text-11 truncate font-semibold tracking-[0.06em] text-(--wr-muted) uppercase">
              {label}
            </dt>
            <dd className="font-reading wr-text-38 leading-[1.15] font-bold tabular-nums">
              {value}
            </dd>
            <dd className="wr-text-13 leading-[1.4] text-(--wr-muted)">
              {detail}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

type PassagePageProps = PageProps & {
  /** Reading a passage should not be cut short by the clock. */
  onInteract: () => void
}

export function PassagePage({ view, format, onInteract }: PassagePageProps) {
  const { t } = useTranslation(undefined, 'report')
  const [index, setIndex] = useState(0)
  const passage = view.passages[index % view.passages.length]
  const length = passage.content.length
  return (
    <>
      <p {...rise(0, eyebrowClass)}>{t('wrapped.passage.eyebrow')}</p>
      <div key={passage.id} className="wr-swap wr-gap-28 flex flex-col">
        <div
          aria-hidden="true"
          {...rise(
            1,
            'font-reading wr-text-120 wr-h-48 leading-[0.6] font-bold text-(--wr-peak)'
          )}
        >
          “
        </div>
        <blockquote
          {...rise(
            2,
            cn(
              'font-reading leading-[1.6] font-semibold text-pretty',
              length <= 60
                ? 'wr-text-28'
                : length <= 100
                  ? 'wr-text-23'
                  : 'wr-text-20'
            )
          )}
        >
          {passage.content}
        </blockquote>
        <div
          {...rise(
            3,
            'wr-gap-4 wr-pt-16 flex flex-col border-t border-(--wr-line)'
          )}
        >
          <cite className="font-reading wr-text-18 line-clamp-2 font-semibold not-italic">
            {passage.book}
          </cite>
          <span className="wr-text-14">
            {[
              passage.author,
              t('wrapped.passage.kept', { day: format.day(passage.day) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      </div>
      <div {...rise(4, 'wr-gap-12 pointer-events-auto flex flex-wrap')}>
        {view.passages.length > 1 ? (
          <button
            type="button"
            onClick={() => {
              onInteract()
              setIndex((current) => current + 1)
            }}
            className="wr-gap-8 wr-px-16 wr-h-44 wr-text-15 wr-rounded-8 flex items-center border border-(--wr-fg) font-semibold outline-none focus-visible:ring-2 focus-visible:ring-(--wr-fg)"
          >
            <Shuffle aria-hidden="true" className="wr-size-18" />
            {t('wrapped.passage.another')}
          </button>
        ) : null}
        <Link
          href={clippingHref(view.owner.slug, passage.id)}
          className="wr-gap-4 wr-h-44 wr-text-15 wr-rounded-8 flex items-center font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-(--wr-fg)"
        >
          {t('wrapped.passage.open')}
          <ArrowUpRight aria-hidden="true" className="wr-size-18" />
        </Link>
      </div>
    </>
  )
}

type SummaryCardProps = PageProps & {
  cardRef?: RefObject<HTMLDivElement | null>
}

/** The card readers save and share: the year on one dark page. */
export function SummaryCard({ view, format, cardRef }: SummaryCardProps) {
  const { t } = useTranslation(undefined, 'report')
  const stats: [string, string][] = [
    [
      format.number(view.highlights),
      t('wrapped.summary.highlights', { count: view.highlights }),
    ],
    [
      format.number(view.booksCount),
      t('wrapped.summary.books', { count: view.booksCount }),
    ],
    [
      format.number(view.activeDays),
      t('wrapped.summary.days', { count: view.activeDays }),
    ],
    [
      format.number(view.streak?.days ?? 0),
      t('wrapped.summary.streak', { count: view.streak?.days ?? 0 }),
    ],
  ]
  return (
    <div
      ref={cardRef}
      className="wr-ink wr-gap-20 wr-rounded-12 flex flex-col overflow-hidden bg-(--wr-bg) text-(--wr-fg)"
      style={{
        padding: 'calc(var(--u) * 22) calc(var(--u) * 22) calc(var(--u) * 18)',
      }}
    >
      <p className="wr-text-12 truncate font-semibold tracking-[0.1em] text-(--wr-muted) uppercase">
        {t('wrapped.summary.eyebrow', { name: view.owner.name, ...raw })}
      </p>
      <div
        className="wr-slab self-start bg-(--wr-mark) text-(--wr-on-mark)"
        style={{
          marginLeft: 'calc(var(--u) * -22)',
          padding:
            'calc(var(--u) * 2) calc(var(--u) * 20) calc(var(--u) * 8) calc(var(--u) * 22)',
        }}
      >
        <p className="font-reading wr-text-68 leading-none font-bold tracking-[-0.04em] tabular-nums">
          {view.year}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-[calc(var(--u)*12)] gap-y-[calc(var(--u)*18)]">
        {stats.map(([value, label]) => (
          <div key={label} className="wr-gap-2 flex flex-col">
            <dd className="font-reading wr-text-32 leading-none font-bold tabular-nums">
              {value}
            </dd>
            <dt className="wr-text-12 text-(--wr-muted)">{label}</dt>
          </div>
        ))}
      </dl>
      {view.topBooks.length > 0 ? (
        <div className="wr-gap-8 wr-pt-14 flex flex-col border-t border-(--wr-line)">
          <p className="wr-text-12 font-semibold tracking-[0.1em] text-(--wr-muted) uppercase">
            {t('wrapped.summary.topBooks')}
          </p>
          <ol className="wr-gap-6 flex flex-col">
            {view.topBooks.slice(0, 3).map((book, index) => (
              <li key={book.key} className="wr-gap-10 flex items-baseline">
                <span className="wr-text-12 wr-w-10 shrink-0 text-(--wr-muted)">
                  {index + 1}
                </span>
                <span className="font-reading wr-text-16 truncate font-semibold">
                  {book.name}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="wr-text-12 text-(--wr-muted)">
        {t('wrapped.summary.footer')}
      </p>
    </div>
  )
}
