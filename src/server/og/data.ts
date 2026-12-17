import 'server-only'
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'

import { activeClipping } from '@/server/clippings/queries'
import { parseUserParam } from '@/server/data/user-param'
import { getDatabase } from '@/server/db'
import { clippings, users } from '@/server/db/schema'

/**
 * What the social images draw, read straight from the database and only ever
 * public: a card is cached publicly and fetched by crawlers, so it must look
 * the same whoever asks, the owner included. Each function answers null (or
 * zeros) for anything private, deleted or missing; the route then draws the
 * site's own card instead of failing.
 */

const db = () => getDatabase().db
const activeUser = isNull(users.deletedAt)
const publicClipping = and(activeClipping, eq(clippings.visible, true))
/** Book ids Wenqu can resolve; Kindle titles it couldn't match have none. */
const hasBook = sql`char_length(${clippings.bookId}) > 3`

export type OgReader = {
  id: number
  name: string
  avatar: string
  domain: string
  bio: string
  createdAt: Date
}

const readerColumns = {
  id: users.id,
  name: users.name,
  avatar: users.avatar,
  domain: users.domain,
  bio: users.bio,
  createdAt: users.createdAt,
}

/** The reader a `/dash/[userid]` segment names, as resolvePathUser reads it. */
export async function ogReader(param: string): Promise<OgReader | null> {
  const parsed = parseUserParam(param)
  if ('id' in parsed) {
    const [byId] = await db()
      .select(readerColumns)
      .from(users)
      .where(and(eq(users.id, parsed.id), activeUser))
      .limit(1)
    if (byId) return byId
  }
  const domain = 'domain' in parsed ? parsed.domain : param.toLowerCase()
  if (!domain) return null
  const [byDomain] = await db()
    .select(readerColumns)
    .from(users)
    .where(and(sql`lower(${users.domain}) = ${domain}`, activeUser))
    .limit(1)
  return byDomain ?? null
}

/** A public highlight and the reader who kept it. */
export async function ogClipping(id: number) {
  const [row] = await db()
    .select({
      id: clippings.id,
      title: clippings.title,
      content: clippings.content,
      bookId: clippings.bookId,
      createdAt: clippings.createdAt,
      reader: readerColumns,
    })
    .from(clippings)
    .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
    .where(and(eq(clippings.id, id), publicClipping))
    .limit(1)
  return row ?? null
}

/**
 * How many public highlights a reader has from one book, the title Kindle
 * gave it, and one passage to quote: the one closest to a line or two long.
 */
export async function ogShelfBook(readerId: number, doubanId: string) {
  const where = and(
    eq(clippings.createdBy, readerId),
    eq(clippings.bookId, doubanId),
    publicClipping
  )
  const [[total], [excerpt]] = await Promise.all([
    db().select({ value: count() }).from(clippings).where(where),
    db()
      .select({ content: clippings.content, title: clippings.title })
      .from(clippings)
      .where(where)
      .orderBy(
        sql`abs(char_length(${clippings.content}) - 60)`,
        desc(clippings.id)
      )
      .limit(1),
  ])
  return {
    highlights: Number(total?.value ?? 0),
    excerpt: excerpt?.content ?? null,
    kindleTitle: excerpt?.title ?? null,
  }
}

/** A reader's public highlights and books, and their newest short highlight. */
export async function ogReaderStats(readerId: number) {
  const where = and(eq(clippings.createdBy, readerId), publicClipping)
  const [[totals], [latest]] = await Promise.all([
    db()
      .select({
        highlights: count(),
        books: sql<number>`count(distinct ${clippings.bookId}) filter (where ${hasBook})`,
      })
      .from(clippings)
      .where(where),
    db()
      .select({
        content: clippings.content,
        title: clippings.title,
        bookId: clippings.bookId,
      })
      .from(clippings)
      .where(and(where, sql`char_length(${clippings.content}) <= 200`))
      .orderBy(desc(clippings.id))
      .limit(1),
  ])
  return {
    highlights: Number(totals?.highlights ?? 0),
    books: Number(totals?.books ?? 0),
    latest: latest ?? null,
  }
}
