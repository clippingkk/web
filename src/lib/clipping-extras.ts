import type { HighlightReaction, HighlightSource } from '@/lib/highlights'

/**
 * What a highlight card shows besides the passage: where it came from, the
 * owner's own Kindle note, and what other readers did with it. Served by
 * `GET /api/v3/clippings/extras` (`src/server/clippings/extras.ts`), and the
 * same fields a `HighlightItem` carries, so every card reads them one way.
 */
export type ClippingExtras = {
  id: number
  source: HighlightSource
  /** The note the reader typed in Kindle, for the owner's eyes only. */
  note: string | null
  comments: number
  reactions: HighlightReaction[]
}

export function extrasPath(ids: number[]) {
  return `/api/v3/clippings/extras?ids=${ids.join(',')}`
}
