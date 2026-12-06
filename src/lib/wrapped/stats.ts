import { isValidDoubanId } from '@/services/wenqu'

/** One highlight, as much of it as the year's numbers need. */
export type WrappedRow = {
  id: number
  bookId: string
  /** The Kindle title: the only name an unmatched book has. */
  title: string
  createdAt: Date
  /** Characters in the passage, for choosing ones that fit a page. */
  length: number
}

export type WrappedBook = {
  /** Stable within a report: the Douban id, or the Kindle title without one. */
  key: string
  doubanId: string | null
  title: string
  count: number
  /** Local dates, `YYYY-MM-DD`. */
  firstDay: string
  lastDay: string
}

export type WrappedStats = {
  year: number
  timeZone: string
  highlights: number
  /** Most highlighted first. */
  books: WrappedBook[]
  activeDays: number
  /** January first. */
  months: number[]
  /** Monday first. */
  weekdays: number[]
  streak: { days: number; from: string; to: string } | null
  busiestDay: { date: string; count: number; books: number } | null
  /** Highlights short enough to quote on one page, a few books apart. */
  passageIds: number[]
}

const PASSAGES = 8
const DAY_MS = 86_400_000

/** A time zone `Intl` accepts, or UTC. Cookie values pass through here. */
export function safeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 64) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: value,
    }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

/**
 * The widest window a calendar year can cover in any time zone (UTC-12 to
 * UTC+14). `buildWrapped` keeps only the rows whose local date is in `year`.
 */
export function wrappedWindow(year: number) {
  return {
    from: new Date(Date.UTC(year, 0, 1) - 14 * 3_600_000),
    to: new Date(Date.UTC(year + 1, 0, 1) + 12 * 3_600_000),
  }
}

function localDate(timeZone: string) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
  return (date: Date) => {
    let year = 0
    let month = 0
    let day = 0
    for (const part of format.formatToParts(date)) {
      if (part.type === 'year') year = Number(part.value)
      else if (part.type === 'month') month = Number(part.value)
      else if (part.type === 'day') day = Number(part.value)
    }
    return { year, month, day }
  }
}

const pad = (value: number) => String(value).padStart(2, '0')
const dayKey = (year: number, month: number, day: number) =>
  `${year}-${pad(month)}-${pad(day)}`
/** Days since the epoch for a `YYYY-MM-DD` key, to tell neighbours apart. */
const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / DAY_MS

/** Books are told apart by Douban id, or by Kindle title without one. */
export function wrappedBookKey(row: Pick<WrappedRow, 'bookId' | 'title'>) {
  return isValidDoubanId(row.bookId)
    ? `d:${row.bookId}`
    : `t:${row.title.trim()}`
}

/** A stable shuffle: the same report picks the same passages every time. */
const scatter = (id: number) => Math.imul(id, 2_654_435_761) >>> 0

/** The reader's year, counted in their own time zone. */
export function buildWrapped(
  rows: readonly WrappedRow[],
  year: number,
  timeZone: string
): WrappedStats {
  const toLocal = localDate(timeZone)
  const months = Array.from({ length: 12 }, () => 0)
  const weekdays = Array.from({ length: 7 }, () => 0)
  const days = new Map<string, { count: number; books: Set<string> }>()
  const books = new Map<string, WrappedBook>()
  const quotable = new Map<string, WrappedRow[]>()
  let highlights = 0

  for (const row of rows) {
    const local = toLocal(row.createdAt)
    if (local.year !== year) continue
    highlights++
    months[local.month - 1]++
    const weekday = new Date(
      Date.UTC(local.year, local.month - 1, local.day)
    ).getUTCDay()
    weekdays[(weekday + 6) % 7]++

    const matched = isValidDoubanId(row.bookId)
    const key = wrappedBookKey(row)
    const date = dayKey(local.year, local.month, local.day)
    const day = days.get(date) ?? { count: 0, books: new Set<string>() }
    day.count++
    day.books.add(key)
    days.set(date, day)

    const book = books.get(key)
    if (book) {
      book.count++
      if (date < book.firstDay) book.firstDay = date
      if (date > book.lastDay) book.lastDay = date
    } else {
      books.set(key, {
        key,
        doubanId: matched ? row.bookId : null,
        title: row.title.trim(),
        count: 1,
        firstDay: date,
        lastDay: date,
      })
    }

    if (row.length >= 16 && row.length <= 150) {
      const list = quotable.get(key) ?? []
      list.push(row)
      quotable.set(key, list)
    }
  }

  const ranked = [...books.values()].toSorted(
    (a, b) => b.count - a.count || a.firstDay.localeCompare(b.firstDay)
  )

  const dates = [...days.keys()].toSorted()
  let streak: WrappedStats['streak'] = null
  let start = 0
  for (let i = 0; i < dates.length; i++) {
    if (i > 0 && dayNumber(dates[i]) - dayNumber(dates[i - 1]) !== 1) start = i
    const length = i - start + 1
    if (!streak || length > streak.days)
      streak = { days: length, from: dates[start], to: dates[i] }
  }

  let busiestDay: WrappedStats['busiestDay'] = null
  for (const date of dates) {
    const day = days.get(date)!
    if (!busiestDay || day.count > busiestDay.count)
      busiestDay = { date, count: day.count, books: day.books.size }
  }

  // One passage a book, the most-read books first, then round again.
  const pools = ranked
    .map((book) =>
      (quotable.get(book.key) ?? []).toSorted(
        (a, b) => scatter(a.id) - scatter(b.id)
      )
    )
    .filter((pool) => pool.length > 0)
  const passageIds: number[] = []
  for (let round = 0; passageIds.length < PASSAGES; round++) {
    let took = false
    for (const pool of pools) {
      if (passageIds.length >= PASSAGES) break
      if (pool[round]) {
        passageIds.push(pool[round].id)
        took = true
      }
    }
    if (!took) break
  }

  return {
    year,
    timeZone,
    highlights,
    books: ranked,
    activeDays: dates.length,
    months,
    weekdays,
    streak,
    busiestDay,
    passageIds,
  }
}
