import 'server-only'
import { dehydrate, type DehydratedState } from '@tanstack/react-query'
import { cacheLife, cacheTag } from 'next/cache'

import { getReactQueryClient } from '@/services/ajax'
import {
  chunkDoubanIds,
  isValidDoubanId,
  type WenquBook,
  wenquBooksByIdsQueryOptions,
  wenquRequest,
  type WenquSearchResponse,
} from '@/services/wenqu'

/** Long enough for a slow answer, short enough that a hung Wenqu can't hold a page. */
const WENQU_TIMEOUT_MS = 4000

/**
 * One Wenqu search, shared by every request on this server. Book metadata
 * barely changes, so an answer is kept for days. A failure is kept for a
 * minute or so, so an outage costs one slow call a minute, not one a render.
 * It returns null rather than throwing: errors lose their message crossing
 * the cache boundary.
 */
async function cachedSearch(
  query: string
): Promise<WenquSearchResponse | null> {
  'use cache'
  cacheTag('wenqu')
  try {
    const response = await wenquRequest<WenquSearchResponse>(
      `/books/search?${query}`,
      { signal: AbortSignal.timeout(WENQU_TIMEOUT_MS) }
    )
    cacheLife('days')
    return response
  } catch (error) {
    cacheLife('minutes')
    console.warn(`wenqu: search ${query} failed`, error)
    return null
  }
}

/**
 * The book for a Douban id, or null when there is none or Wenqu can't say.
 * Pages render without Wenqu: covers fall back to the typographic cover.
 */
export async function wenquBook(doubanId: string): Promise<WenquBook | null> {
  if (!isValidDoubanId(doubanId)) return null
  const response = await cachedSearch(`dbId=${encodeURIComponent(doubanId)}`)
  return response?.books.length === 1 ? response.books[0] : null
}

export type PrefetchedBooks = {
  /** Hydrates the client's useMultipleBook queries (same chunk keys). */
  state: DehydratedState
  byId: Map<string, WenquBook>
}

/**
 * Fetches Wenqu metadata for the given Douban ids into the request's query
 * client. Wenqu being slow or down never fails the page: a chunk it couldn't
 * answer is left out of the dehydrated state, so the browser asks again.
 */
export async function prefetchWenquBooks(
  doubanIds: readonly string[]
): Promise<PrefetchedBooks> {
  const rq = getReactQueryClient()
  const chunks = chunkDoubanIds(doubanIds)
  const results = await Promise.allSettled(
    chunks.map((chunk) =>
      rq.fetchQuery({
        ...wenquBooksByIdsQueryOptions(chunk),
        queryFn: async () => {
          const response = await cachedSearch(
            chunk.map((id) => `dbIds=${encodeURIComponent(id)}`).join('&')
          )
          if (!response) throw new Error('Wenqu unavailable')
          return response
        },
      })
    )
  )
  const byId = new Map<string, WenquBook>()
  for (const result of results) {
    if (result.status !== 'fulfilled') continue
    for (const book of result.value.books) {
      byId.set(String(book.doubanId), book)
    }
  }
  return { state: dehydrate(rq), byId }
}
