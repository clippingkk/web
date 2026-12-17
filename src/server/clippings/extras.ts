import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm'

import type { ClippingExtras } from '@/lib/clipping-extras'
import type { HighlightReaction } from '@/lib/highlights'

import { getDatabase } from '../db'
import { clippings, comments, reactions, readerNotes } from '../db/schema'
import { activeClipping, clippingVisibleTo, sourceToEnum } from './queries'

/** The most highlights one request may ask about. */
export const EXTRAS_MAX_IDS = 60

/** Clipping ids from `?ids=1,2,3`: positive integers, deduplicated, capped. */
export function parseClippingIds(value: string | null | undefined) {
  const ids = new Set<number>()
  for (const part of (value ?? '').split(',')) {
    const id = Number(part.trim())
    if (Number.isSafeInteger(id) && id > 0) ids.add(id)
    if (ids.size >= EXTRAS_MAX_IDS) break
  }
  return [...ids]
}

/**
 * Extras for the clippings the viewer may see; ids they may not see, or that
 * don't exist, are left out, so the answer never confirms a private one.
 */
export async function clippingExtras(
  ids: number[],
  viewerId: number
): Promise<ClippingExtras[]> {
  if (ids.length === 0) return []
  const db = getDatabase().db
  const visible = await db
    .select({
      id: clippings.id,
      source: clippings.source,
      createdBy: clippings.createdBy,
    })
    .from(clippings)
    .where(
      and(
        inArray(clippings.id, ids),
        activeClipping,
        clippingVisibleTo(viewerId)
      )
    )
  if (visible.length === 0) return []
  const seen = visible.map((row) => row.id)
  const ownIds = viewerId
    ? visible.filter((row) => row.createdBy === viewerId).map((row) => row.id)
    : []

  const [notes, commentCounts, reactionRows] = await Promise.all([
    ownIds.length
      ? db
          .select({
            clippingId: readerNotes.clippingId,
            content: readerNotes.content,
          })
          .from(readerNotes)
          .where(
            and(
              inArray(readerNotes.clippingId, ownIds),
              eq(readerNotes.userId, viewerId)
            )
          )
          .orderBy(desc(readerNotes.createdAt), desc(readerNotes.id))
      : Promise.resolve([]),
    db
      .select({ clippingId: comments.belongsTo, total: count() })
      .from(comments)
      .where(
        and(
          inArray(comments.belongsTo, seen),
          isNull(comments.deletedAt),
          eq(comments.enabled, true)
        )
      )
      .groupBy(comments.belongsTo),
    db
      .select({
        clippingId: reactions.targetId,
        symbol: reactions.symbol,
        creator: reactions.creator,
      })
      .from(reactions)
      .where(
        and(
          eq(reactions.target, 0),
          inArray(reactions.targetId, seen),
          isNull(reactions.deletedAt)
        )
      )
      .orderBy(reactions.id),
  ])

  const noteOf = new Map<number, string>()
  for (const note of notes) {
    // newest first: the latest note for a highlight wins
    if (note.clippingId && !noteOf.has(note.clippingId))
      noteOf.set(note.clippingId, note.content.trim())
  }
  const commentsOf = new Map(
    commentCounts.map((row) => [row.clippingId, row.total])
  )
  const reactionsOf = new Map<number, Map<string, HighlightReaction>>()
  for (const row of reactionRows) {
    const bySymbol = reactionsOf.get(row.clippingId) ?? new Map()
    reactionsOf.set(row.clippingId, bySymbol)
    const entry = bySymbol.get(row.symbol) ?? {
      symbol: row.symbol,
      count: 0,
      mine: false,
    }
    entry.count += 1
    if (viewerId && row.creator === viewerId) entry.mine = true
    bySymbol.set(row.symbol, entry)
  }

  const order = new Map(ids.map((id, index) => [id, index]))
  return visible
    .map((row) => ({
      id: row.id,
      source: sourceToEnum(row.source) as ClippingExtras['source'],
      note: noteOf.get(row.id) || null,
      comments: commentsOf.get(row.id) ?? 0,
      reactions: [...(reactionsOf.get(row.id)?.values() ?? [])].sort(
        (a, b) => b.count - a.count
      ),
    }))
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}
