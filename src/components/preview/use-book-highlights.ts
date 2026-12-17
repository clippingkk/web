'use client'

import { useCallback, useEffect, useState } from 'react'

import { BookShelfDocument, type BookShelfQuery } from '@/gql/graphql'
import { graphqlRequest } from '@/services/graphql-client'

import { countShareable, pickHighlights, randomWindow } from './poster-text'

export type BookHighlight = BookShelfQuery['book']['clippings'][number]
export type HighlightsStatus = 'idle' | 'loading' | 'ready' | 'error'

// The API serves at most 100 clippings per page.
const POOL_SIZE = 100

/**
 * Random public highlights from one reader's copy of a book. The pool is a
 * random page fetched once per session; shuffling re-picks from it locally.
 */
export function useBookHighlights({
  bookId,
  uid,
  total,
  enabled,
}: {
  bookId: number
  uid: number
  total: number
  enabled: boolean
}) {
  const [pool, setPool] = useState<BookHighlight[]>([])
  const [highlights, setHighlights] = useState<BookHighlight[]>([])
  const [status, setStatus] = useState<HighlightsStatus>(
    enabled ? 'loading' : 'idle'
  )
  const load = useCallback(() => {
    let cancelled = false
    graphqlRequest(
      BookShelfDocument,
      { id: bookId, uid, pagination: randomWindow(total, POOL_SIZE) },
      { quiet: true }
    )
      .then((data) => {
        if (cancelled) return
        const clippings = data.book.clippings
        setPool(clippings)
        setHighlights(pickHighlights(clippings))
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [bookId, uid, total])

  useEffect(() => {
    if (enabled) return load()
  }, [enabled, load])

  const shuffle = useCallback(() => {
    setHighlights((current) =>
      pickHighlights(pool, { exclude: current.map((item) => item.id) })
    )
  }, [pool])

  const retry = useCallback(() => {
    setStatus('loading')
    load()
  }, [load])

  return {
    highlights,
    status,
    canShuffle: countShareable(pool) > highlights.length,
    shuffle,
    retry,
  }
}
