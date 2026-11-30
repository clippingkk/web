import { WENQU_API_HOST, WENQU_SIMPLE_TOKEN } from '../constants/config'
import { getQueryGcTime } from './query-client'

// import * as Sentry from '@sentry/react'

export const duration3Days = 1000 * 60 * 60 * 24 * 3

export function isValidDoubanId(id: string): boolean {
  return id.length > 3
}

type WenquErrorResponse = {
  code: number
  error: string
}

export async function wenquRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  options.headers = {
    ...(options.headers || {}),
    'X-Simple-Check': WENQU_SIMPLE_TOKEN,
  }
  options.credentials = 'include'
  options.mode = 'cors'
  options.next = {
    revalidate: 60 * 60, // 1 hour
  }

  try {
    const response: (T & { error: any }) | WenquErrorResponse = await fetch(
      WENQU_API_HOST + url,
      options
    ).then((res) => res.json())
    if ('error' in response) {
      throw new Error(response.error)
    }
    return response
  } catch (e) {
    // Sentry.captureException(e)
    return Promise.reject(e)
  }
}

export interface WenquBookCoverImageInfo {
  id: number
  blurHashValue: string
  height: number
  width: number
  ratio: number
  edges?: any
}

export interface WenquBookEdge {
  imageInfo?: WenquBookCoverImageInfo
}

export interface WenquBook {
  id: number
  rating: number
  author: string
  pubdate: string
  totalPages: number
  originTitle: string
  image: string
  doubanId: number
  title: string
  url: string
  press: string
  isbn: string
  tags: string[]
  authorIntro: string
  summary: string
  createdAt: string
  updatedAt: string
  edges?: WenquBookEdge
}

export interface WenquSearchResponse {
  count: number
  books: WenquBook[]
}

export async function getWenquBookByDbId(
  dbId: string
): Promise<WenquBook | null> {
  if (!dbId || dbId.length <= 3 || !/^\d+$/.test(dbId)) {
    return null
  }

  const response = await wenquRequest<WenquSearchResponse>(
    `/books/search?dbId=${dbId}`
  )

  return response.books.length === 1 ? response.books[0] : null
}

/**
 * Valid, de-duplicated Douban ids in chunks of 10, the batch size the
 * client hook (useMultipleBook) requests. Server prefetches must use the same
 * chunks so their cache keys hydrate the client queries.
 */
export function chunkDoubanIds(doubanIds: readonly string[]): string[][] {
  const unique: string[] = []
  for (const id of doubanIds) {
    if (isValidDoubanId(id) && !unique.includes(id)) unique.push(id)
  }
  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += 10) {
    chunks.push(unique.slice(i, i + 10))
  }
  return chunks
}

export function wenquBooksByIdsQueryOptions(dbIds: string[]) {
  return {
    queryKey: ['wenqu', 'books', 'dbIds', dbIds] as const,
    queryFn: () =>
      wenquRequest<WenquSearchResponse>(
        `/books/search?dbIds=${dbIds.join('&dbIds=')}`
      ),
    staleTime: duration3Days,
    gcTime: getQueryGcTime(duration3Days),
  }
}
