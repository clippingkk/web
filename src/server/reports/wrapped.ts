import { and, count, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm'

import {
  buildWrapped,
  wrappedBookKey,
  wrappedWindow,
  type WrappedStats,
} from '@/lib/wrapped/stats'

import { activeClipping, clippingVisibleTo } from '../clippings/queries'
import { getDatabase } from '../db'
import { clippings, users } from '../db/schema'

export type WrappedPassage = {
  id: number
  content: string
  /** The book's key in `stats.books`. */
  bookKey: string
  /** Local date, `YYYY-MM-DD`. */
  day: string
}

export type WrappedReport = {
  user: { id: number; name: string; avatar: string; domain: string }
  stats: WrappedStats
  /** Highlights in every year the reader has any, oldest first (UTC years). */
  history: { year: number; count: number }[]
  passages: WrappedPassage[]
}

const db = () => getDatabase().db

const utcYear = sql<string>`to_char(${clippings.createdAt} at time zone 'UTC', 'YYYY')`

/**
 * A reader's year for the Wrapped story, or null when there is no such
 * reader. Only highlights `viewerId` may see are counted, so a visitor's copy
 * of someone's year is built from their public highlights alone.
 */
export async function loadWrapped(input: {
  userId: number
  viewerId: number
  year: number
  timeZone: string
}): Promise<WrappedReport | null> {
  const { userId, viewerId, year, timeZone } = input
  const user = await db().query.users.findFirst({
    columns: { id: true, name: true, avatar: true, domain: true },
    where: and(eq(users.id, userId), isNull(users.deletedAt)),
  })
  if (!user) return null

  const visible = and(
    eq(clippings.createdBy, userId),
    activeClipping,
    clippingVisibleTo(viewerId)
  )
  const { from, to } = wrappedWindow(year)
  const [rows, history] = await Promise.all([
    db()
      .select({
        id: clippings.id,
        bookId: clippings.bookId,
        title: clippings.title,
        createdAt: clippings.createdAt,
        length: sql<number>`char_length(${clippings.content})`.mapWith(Number),
      })
      .from(clippings)
      .where(
        and(
          visible,
          gte(clippings.createdAt, from),
          lt(clippings.createdAt, to)
        )
      ),
    db()
      .select({ year: utcYear, count: count(clippings.id) })
      .from(clippings)
      .where(visible)
      .groupBy(utcYear)
      .orderBy(utcYear),
  ])

  const stats = buildWrapped(rows, year, timeZone)
  const picked = stats.passageIds.length
    ? await db()
        .select({
          id: clippings.id,
          content: clippings.content,
          bookId: clippings.bookId,
          title: clippings.title,
          createdAt: clippings.createdAt,
        })
        .from(clippings)
        .where(and(visible, inArray(clippings.id, stats.passageIds)))
    : []
  const byId = new Map(picked.map((row) => [row.id, row]))
  const dayOf = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return {
    user,
    stats,
    history: history.map((row) => ({
      year: Number(row.year),
      count: row.count,
    })),
    passages: stats.passageIds.flatMap((id) => {
      const row = byId.get(id)
      if (!row) return []
      return [
        {
          id: row.id,
          content: row.content.trim(),
          bookKey: wrappedBookKey(row),
          day: dayOf.format(row.createdAt),
        },
      ]
    }),
  }
}
