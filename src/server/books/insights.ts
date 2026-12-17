import { and, countDistinct, eq, isNull, max, min, sql } from 'drizzle-orm'

import { activeClipping, clippingVisibleTo } from '../clippings/queries'
import { getDatabase } from '../db'
import { clippings, users } from '../db/schema'

/**
 * The numbers above a book page's highlights: when the reader read it, how
 * their highlights spread over the year, and how many readers share it.
 */
export type BookInsights = {
  /** The year the months describe: the year of the latest highlight. */
  year: number | null
  /** Highlights per month of `year`, January first. */
  months: number[]
  firstAt: string | null
  lastAt: string | null
  /** Calendar days from the first highlight to the last, both counted. */
  spanDays: number
  /** Readers with a public highlight from this book. */
  readers: number
}

const DAY = 24 * 60 * 60 * 1000

/** Days from `from` to `to`, both counted, by UTC calendar day. */
export function spanDays(from: Date | null, to: Date | null) {
  if (!from || !to) return 0
  const start = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate()
  )
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
  return Math.max(1, Math.round((end - start) / DAY) + 1)
}

/** Twelve monthly counts for `year` from `YYYY-MM` buckets. */
export function monthsOf(
  year: number | null,
  buckets: { month: string; total: number }[]
) {
  const months = Array.from({ length: 12 }, () => 0)
  if (year === null) return months
  for (const bucket of buckets) {
    const [y, m] = bucket.month.split('-').map(Number)
    if (y === year && m >= 1 && m <= 12) months[m - 1] += bucket.total
  }
  return months
}

function asDate(value: Date | string | null) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export async function bookInsights(input: {
  doubanId: string
  ownerId: number
  viewerId: number
}): Promise<BookInsights> {
  const { doubanId, ownerId, viewerId } = input
  const db = getDatabase().db
  const shelf = and(
    eq(clippings.createdBy, ownerId),
    eq(clippings.bookId, doubanId),
    activeClipping,
    clippingVisibleTo(viewerId)
  )
  const month = sql<string>`to_char(${clippings.createdAt} at time zone 'UTC', 'YYYY-MM')`

  const [[span], buckets, [shared]] = await Promise.all([
    db
      .select({
        first: min(clippings.createdAt),
        last: max(clippings.createdAt),
      })
      .from(clippings)
      .where(shelf),
    db
      .select({ month, total: sql<number>`count(*)::int` })
      .from(clippings)
      .where(shelf)
      .groupBy(month),
    db
      .select({ readers: countDistinct(clippings.createdBy) })
      .from(clippings)
      .innerJoin(users, eq(users.id, clippings.createdBy))
      .where(
        and(
          eq(clippings.bookId, doubanId),
          eq(clippings.visible, true),
          activeClipping,
          isNull(users.deletedAt)
        )
      ),
  ])

  const first = asDate(span?.first ?? null)
  const last = asDate(span?.last ?? null)
  const year = last ? last.getUTCFullYear() : null
  return {
    year,
    months: monthsOf(
      year,
      buckets.map((b) => ({ month: b.month, total: Number(b.total) }))
    ),
    firstAt: first?.toISOString() ?? null,
    lastAt: last?.toISOString() ?? null,
    spanDays: spanDays(first, last),
    readers: Number(shared?.readers ?? 0),
  }
}
