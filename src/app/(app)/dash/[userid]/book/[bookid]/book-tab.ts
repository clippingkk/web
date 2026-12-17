'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'

export const BOOK_TABS = ['highlights', 'about', 'discussion', 'ai'] as const
export type BookTab = (typeof BOOK_TABS)[number]

/** Id of the tab list, so a link elsewhere on the page can scroll to it. */
export const BOOK_TABS_ID = 'book-tabs'

export function parseBookTab(value: string | null): BookTab {
  return BOOK_TABS.find((tab) => tab === value) ?? 'highlights'
}

/**
 * The book page's open tab, kept in `?tab=` so a link (from the web or the
 * iOS app) can open the discussion. Switching uses `history.replaceState`,
 * which Next.js syncs with `useSearchParams` without a server round trip.
 */
export function useBookTab(): [BookTab, (tab: BookTab) => void] {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tab = parseBookTab(searchParams.get('tab'))

  const setTab = useCallback(
    (next: BookTab) => {
      const params = new URLSearchParams(searchParams.toString())
      if (next === 'highlights') params.delete('tab')
      else params.set('tab', next)
      const query = params.toString()
      window.history.replaceState(
        null,
        '',
        `${pathname}${query ? `?${query}` : ''}${window.location.hash}`
      )
    },
    [pathname, searchParams]
  )

  return [tab, setTab]
}
