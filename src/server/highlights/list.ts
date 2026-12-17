import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  type SQL,
  sql,
} from 'drizzle-orm'

import {
  type HighlightBook,
  type HighlightFilters,
  type HighlightItem,
  type HighlightPage,
  type HighlightStats,
  periodStarts,
} from '@/lib/highlights'

import {
  activeClipping,
  clippingVisibleTo,
  matchedBook,
  sourceToEnum,
} from '../clippings/queries'
import { getDatabase } from '../db'
import { clippings, comments, reactions, readerNotes } from '../db/schema'
import { clippingMatches } from '../db/search'

/**
 * The Highlights page (`/dash/[userid]/highlights`, `GET /api/v3/highlights`):
 * one reader's highlights, filtered and paged. The owner sees every highlight,
 * Only me included, with their Kindle notes; anyone else sees public ones only
 * and never a note.
 */

const db = () => getDatabase().db

const activeComment = and(
  isNull(comments.deletedAt),
  eq(comments.enabled, true)
)

/** Highlights of `ownerId` that `viewerId` (0 when signed out) may see. */
function ownerScope(ownerId: number, viewerId: number) {
  return and(
    eq(clippings.createdBy, ownerId),
    activeClipping,
    clippingVisibleTo(viewerId)
  )
}

const noteOf = (ownerId: number) =>
  and(eq(readerNotes.clippingId, clippings.id), eq(readerNotes.userId, ownerId))

function filterConditions(
  ownerId: number,
  viewerId: number,
  filters: HighlightFilters
) {
  const isOwner = viewerId === ownerId
  const conditions: (SQL | undefined)[] = [ownerScope(ownerId, viewerId)]
  if (filters.book) conditions.push(eq(clippings.bookId, filters.book))
  if (isOwner && filters.visibility === 'public')
    conditions.push(eq(clippings.visible, true))
  if (isOwner && filters.visibility === 'private')
    conditions.push(eq(clippings.visible, false))
  if (isOwner && filters.withNote)
    conditions.push(
      exists(
        db()
          .select({ one: sql`1` })
          .from(readerNotes)
          .where(noteOf(ownerId))
      )
    )
  if (filters.q) conditions.push(clippingMatches(filters.q))
  return and(...conditions)
}

function ordering(filters: HighlightFilters) {
  if (filters.sort === 'oldest') return [asc(clippings.id)]
  if (filters.sort === 'book')
    // Books with the most matching highlights first, newest first inside one.
    return [
      desc(sql`count(*) over (partition by ${clippings.bookId})`),
      asc(clippings.bookId),
      desc(clippings.id),
    ]
  return [desc(clippings.id)]
}

/** One page of a reader's highlights, with the total that match. */
export async function listHighlights(input: {
  ownerId: number
  viewerId: number
  filters: HighlightFilters
  limit: number
  offset: number
}): Promise<HighlightPage> {
  const { ownerId, viewerId, filters } = input
  const isOwner = viewerId === ownerId
  const limit = Math.min(Math.max(input.limit, 1), 100)
  const offset = Math.max(input.offset, 0)
  const where = filterConditions(ownerId, viewerId, filters)

  const [[{ total }], rows] = await Promise.all([
    db().select({ total: count() }).from(clippings).where(where),
    db()
      .select({
        id: clippings.id,
        content: clippings.content,
        title: clippings.title,
        bookId: clippings.bookId,
        pageAt: clippings.pageAt,
        createdAt: clippings.createdAt,
        visible: clippings.visible,
        source: clippings.source,
      })
      .from(clippings)
      .where(where)
      .orderBy(...ordering(filters))
      .limit(limit)
      .offset(offset),
  ])

  const ids = rows.map((row) => row.id)
  const [notes, commentCounts, reactionRows] = ids.length
    ? await Promise.all([
        isOwner
          ? db()
              .select({
                clippingId: readerNotes.clippingId,
                content: readerNotes.content,
              })
              .from(readerNotes)
              .where(
                and(
                  eq(readerNotes.userId, ownerId),
                  inArray(readerNotes.clippingId, ids)
                )
              )
              .orderBy(asc(readerNotes.id))
          : Promise.resolve([]),
        db()
          .select({ clippingId: comments.belongsTo, value: count() })
          .from(comments)
          .where(and(activeComment, inArray(comments.belongsTo, ids)))
          .groupBy(comments.belongsTo),
        db()
          .select({
            clippingId: reactions.targetId,
            symbol: reactions.symbol,
            value: count(),
            mine: viewerId
              ? sql<boolean>`bool_or(${reactions.creator} = ${viewerId})`
              : sql<boolean>`false`,
          })
          .from(reactions)
          .where(
            and(
              eq(reactions.target, 0),
              inArray(reactions.targetId, ids),
              isNull(reactions.deletedAt)
            )
          )
          .groupBy(reactions.targetId, reactions.symbol),
      ])
    : [[], [], []]

  const noteById = new Map<number, string>()
  for (const note of notes) {
    if (note.clippingId !== null && !noteById.has(note.clippingId))
      noteById.set(note.clippingId, note.content)
  }
  const commentsById = new Map(
    commentCounts.map((row) => [row.clippingId, row.value])
  )
  const reactionsById = Map.groupBy(reactionRows, (row) => row.clippingId)

  return {
    total,
    items: rows.map((row): HighlightItem => ({
      id: row.id,
      content: row.content,
      title: row.title,
      bookId: row.bookId,
      pageAt: row.pageAt,
      createdAt: row.createdAt.toISOString(),
      visible: row.visible,
      source: sourceToEnum(row.source),
      note: noteById.get(row.id) ?? null,
      comments: commentsById.get(row.id) ?? 0,
      reactions: (reactionsById.get(row.id) ?? [])
        .map((r) => ({
          symbol: r.symbol,
          count: r.value,
          mine: Boolean(r.mine),
        }))
        .sort((a, b) => b.count - a.count),
    })),
  }
}

/** The books a reader has highlights in, most highlights first. */
export async function highlightBooks(
  ownerId: number,
  viewerId: number
): Promise<HighlightBook[]> {
  const rows = await db()
    .select({
      doubanId: clippings.bookId,
      title: sql<string>`max(${clippings.title})`,
      count: count(),
    })
    .from(clippings)
    .where(and(ownerScope(ownerId, viewerId), matchedBook))
    .groupBy(clippings.bookId)
    .orderBy(desc(count()), asc(clippings.bookId))
    .limit(500)
  return rows
}

/** The page's metric cards. Months and years start in the reader's time zone. */
export async function highlightStats(
  ownerId: number,
  viewerId: number,
  timeZone: string,
  now = new Date()
): Promise<HighlightStats> {
  const isOwner = viewerId === ownerId
  const starts = periodStarts(now, timeZone)
  const [[row], [notes]] = await Promise.all([
    db()
      .select({
        total: count(),
        thisMonth: sql<number>`count(*) filter (where ${clippings.createdAt} >= ${starts.month.toISOString()})`,
        thisYear: sql<number>`count(*) filter (where ${clippings.createdAt} >= ${starts.year.toISOString()})`,
        books: sql<number>`count(distinct ${clippings.bookId}) filter (where ${matchedBook})`,
        booksThisYear: sql<number>`count(distinct ${clippings.bookId}) filter (where ${matchedBook} and ${clippings.createdAt} >= ${starts.year.toISOString()})`,
        private: sql<number>`count(*) filter (where not ${clippings.visible})`,
      })
      .from(clippings)
      .where(ownerScope(ownerId, viewerId)),
    isOwner
      ? db()
          .select({ value: count() })
          .from(readerNotes)
          .where(eq(readerNotes.userId, ownerId))
      : Promise.resolve([{ value: 0 }]),
  ])
  return {
    total: Number(row.total),
    thisMonth: Number(row.thisMonth),
    thisYear: Number(row.thisYear),
    books: Number(row.books),
    booksThisYear: Number(row.booksThisYear),
    notes: isOwner ? Number(notes.value) : null,
    private: isOwner ? Number(row.private) : null,
  }
}
