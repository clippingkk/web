import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm'

import type { ChatBook, ChatClipping, ChatReader } from '@/lib/ai/chat-tools'
import { bookHref, clippingHref, dashHref } from '@/utils/profile.utils'

import {
  activeClipping,
  clippingVisibleTo,
  containsPattern,
  matchedBook,
} from '../../clippings/queries'
import { getDatabase } from '../../db'
import { bookComments, clippings, users } from '../../db/schema'
import { clippingMatches } from '../../db/search'
import { booksByDoubanIds, type BookMeta } from '../../mcp/books'

/**
 * What the chat's tools read. Everything is either the reader's own
 * (`createdBy = userId`) or public (`visible`), never another reader's private
 * highlight, and every quotation comes from the database.
 */

const db = () => getDatabase().db
const activeUser = isNull(users.deletedAt)

export interface LibraryContext {
  userId: number
  /** An absolute link to a ClippingKK page. */
  url: (path: string) => string
  /** The reader's IANA time zone, for the days they name. */
  timeZone: string
}

export const iso = (value: Date | string | null | undefined) =>
  value ? new Date(value).toISOString() : null

const isMatched = (bookId: string) => bookId !== '' && bookId !== '0'

type Owner = ChatClipping['owner']

async function owners(ids: readonly number[]) {
  const unique = [...new Set(ids)]
  if (!unique.length) return new Map<number, Owner>()
  const rows = await db()
    .select({
      id: users.id,
      name: users.name,
      avatar: users.avatar,
      domain: users.domain,
    })
    .from(users)
    .where(inArray(users.id, unique))
  return new Map(
    rows.map((row) => [row.id, { ...row, domain: row.domain || null }])
  )
}

type ClippingRow = typeof clippings.$inferSelect

export async function presentClippings(
  context: LibraryContext,
  rows: readonly ClippingRow[]
): Promise<ChatClipping[]> {
  const [people, books] = await Promise.all([
    owners(rows.map((row) => row.createdBy)),
    booksByDoubanIds(rows.map((row) => row.bookId).filter(isMatched)),
  ])
  return rows.map((row) => {
    const owner = people.get(row.createdBy) ?? {
      id: row.createdBy,
      name: '',
      avatar: '',
      domain: null,
    }
    const doubanId = isMatched(row.bookId) ? row.bookId : null
    const book = doubanId ? books.get(doubanId) : undefined
    return {
      id: row.id,
      content: row.content,
      pageAt: row.pageAt,
      createdAt: iso(row.createdAt),
      visible: row.visible,
      book: {
        title: book?.title || row.title,
        doubanId,
        author: book?.author || null,
        cover: book?.cover || null,
      },
      owner,
      url: context.url(clippingHref(owner, row.id)),
    }
  })
}

/** The UTC instant a day starts in `timeZone`, for a `YYYY-MM-DD` the reader named. */
export function dayStart(day: string, timeZone: string) {
  const guess = new Date(`${day}T00:00:00Z`)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(guess)
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)
  const local = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second')
  )
  return new Date(guess.getTime() - (local - guess.getTime()))
}

export interface ClippingSearch {
  query?: string
  doubanId?: string
  bookTitle?: string
  from?: string
  to?: string
  scope: 'mine' | 'public'
  limit: number
}

export async function searchLibrary(
  context: LibraryContext,
  search: ClippingSearch
) {
  const conditions: (SQL | undefined)[] = [
    activeClipping,
    search.scope === 'mine'
      ? eq(clippings.createdBy, context.userId)
      : eq(clippings.visible, true),
    search.query ? clippingMatches(search.query) : undefined,
    search.doubanId ? eq(clippings.bookId, search.doubanId) : undefined,
    search.bookTitle
      ? ilike(clippings.title, containsPattern(search.bookTitle))
      : undefined,
    search.from
      ? gte(clippings.createdAt, dayStart(search.from, context.timeZone))
      : undefined,
    search.to
      ? lt(clippings.createdAt, dayStart(search.to, context.timeZone))
      : undefined,
  ]
  const where = and(...conditions)
  const [rows, [{ total }]] = await Promise.all([
    db()
      .select({ clipping: clippings })
      .from(clippings)
      .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
      .where(where)
      .orderBy(desc(clippings.createdAt), desc(clippings.id))
      .limit(search.limit),
    search.scope === 'mine'
      ? db().select({ total: count() }).from(clippings).where(where)
      : Promise.resolve([{ total: -1 }]),
  ])
  const items = await presentClippings(
    context,
    rows.map((row) => row.clipping)
  )
  return {
    total: total < 0 ? items.length : total,
    scope: search.scope,
    query: search.query ?? null,
    items,
  }
}

/** The reader's own highlight or any public one, or null. */
export async function visibleClipping(context: LibraryContext, id: number) {
  const [row] = await db()
    .select({ clipping: clippings })
    .from(clippings)
    .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
    .where(
      and(
        eq(clippings.id, id),
        activeClipping,
        clippingVisibleTo(context.userId)
      )
    )
    .limit(1)
  if (!row) return null
  const [clipping] = await presentClippings(context, [row.clipping])
  return clipping
}

function chatBook(
  context: LibraryContext,
  row: {
    doubanId: string
    kindleTitle: string | null
    clippingsCount: number
    lastReadingAt: Date | string | null
  },
  meta: BookMeta | undefined
): ChatBook {
  return {
    doubanId: row.doubanId,
    title: meta?.title || row.kindleTitle || '',
    author: meta?.author || null,
    cover: meta?.cover || null,
    rating: meta?.rating || null,
    clippingsCount: Number(row.clippingsCount),
    lastReadingAt: iso(row.lastReadingAt),
    url: context.url(bookHref(context.userId, row.doubanId)),
  }
}

const own = (userId: number) =>
  and(eq(clippings.createdBy, userId), activeClipping)

export async function presentBooks(
  context: LibraryContext,
  rows: readonly {
    doubanId: string
    kindleTitle: string | null
    clippingsCount: number
    lastReadingAt: Date | string | null
  }[]
) {
  const books = await booksByDoubanIds(rows.map((row) => row.doubanId))
  return rows.map((row) => chatBook(context, row, books.get(row.doubanId)))
}

export async function shelf(context: LibraryContext, limit: number) {
  const where = and(own(context.userId), matchedBook)
  const [rows, [{ total }]] = await Promise.all([
    db()
      .select({
        doubanId: clippings.bookId,
        kindleTitle: sql<string>`min(${clippings.title})`,
        clippingsCount: count(clippings.id),
        lastReadingAt: sql<Date>`max(${clippings.createdAt})`,
      })
      .from(clippings)
      .where(where)
      .groupBy(clippings.bookId)
      .orderBy(desc(sql`max(${clippings.createdAt})`))
      .limit(limit),
    db()
      .select({ total: countDistinct(clippings.bookId) })
      .from(clippings)
      .where(where),
  ])
  return { total, items: await presentBooks(context, rows) }
}

export async function bookDetail(context: LibraryContext, doubanId: string) {
  const [[reading], [{ comments }], books] = await Promise.all([
    db()
      .select({
        clippingsCount: count(clippings.id),
        startReadingAt: sql<Date | null>`min(${clippings.createdAt})`,
        lastReadingAt: sql<Date | null>`max(${clippings.createdAt})`,
        kindleTitle: sql<string | null>`min(${clippings.title})`,
      })
      .from(clippings)
      .where(and(own(context.userId), eq(clippings.bookId, doubanId))),
    db()
      .select({ comments: count(bookComments.id) })
      .from(bookComments)
      .where(
        and(eq(bookComments.bookId, doubanId), isNull(bookComments.deletedAt))
      ),
    booksByDoubanIds([doubanId]),
  ])
  const meta = books.get(doubanId)
  if (!meta && !reading.clippingsCount) return null
  return {
    ...chatBook(context, { doubanId, ...reading }, meta),
    press: meta?.press || null,
    pubdate: meta?.pubdate || null,
    summary: meta?.summary || null,
    tags: meta?.tags ?? [],
    startReadingAt: iso(reading.startReadingAt),
    commentCount: comments,
  }
}

/** Other readers with public highlights in a book, the most first. */
export async function readersOf(
  context: LibraryContext,
  doubanId: string
): Promise<ChatReader[]> {
  const rows = await db()
    .select({
      id: users.id,
      name: users.name,
      avatar: users.avatar,
      domain: users.domain,
      publicCount: count(clippings.id),
    })
    .from(clippings)
    .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
    .where(
      and(
        eq(clippings.bookId, doubanId),
        eq(clippings.visible, true),
        activeClipping,
        ne(clippings.createdBy, context.userId)
      )
    )
    .groupBy(users.id, users.name, users.avatar, users.domain)
    .orderBy(desc(count(clippings.id)))
    .limit(12)
  return rows.map((row) => ({
    ...row,
    domain: row.domain || null,
    url: context.url(dashHref({ id: row.id, domain: row.domain })),
  }))
}
