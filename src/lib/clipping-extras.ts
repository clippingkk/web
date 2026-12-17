/**
 * What a highlight card shows besides the passage: where it came from, the
 * owner's own Kindle note, and what other readers did with it. Served by
 * `GET /api/v3/clippings/extras` (`src/server/clippings/extras.ts`).
 */
export type ClippingReactionCount = {
  symbol: string
  count: number
  /** The viewer reacted with this symbol. */
  done: boolean
}

export type ClippingExtras = {
  id: number
  source: 'kindle' | 'weread' | 'unknown'
  /** The note the reader typed in Kindle, for the owner's eyes only. */
  note: string | null
  commentsCount: number
  reactions: ClippingReactionCount[]
}

export function extrasPath(ids: number[]) {
  return `/api/v3/clippings/extras?ids=${ids.join(',')}`
}
