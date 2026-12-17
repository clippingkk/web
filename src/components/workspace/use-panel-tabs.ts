'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'

import {
  afterClose,
  type PanelTab,
  panelTarget,
  showTab,
  tabTitle,
} from '@/lib/workspace'

const STORAGE_KEY = 'ck:panel-tabs'
const NONE: PanelTab[] = []

function readStored(): PanelTab[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value)
      ? value.filter(
          (tab): tab is PanelTab =>
            !!tab &&
            typeof tab.key === 'string' &&
            typeof tab.href === 'string' &&
            typeof tab.kind === 'string'
        )
      : []
  } catch {
    return []
  }
}

/** The tabs of this browser tab's session, kept in session storage. */
const store = {
  tabs: null as PanelTab[] | null,
  listeners: new Set<() => void>(),
  get(): PanelTab[] {
    store.tabs ??= readStored()
    return store.tabs
  },
  set(next: PanelTab[]) {
    if (next === store.tabs) return
    store.tabs = next
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // private mode: the tabs last until a reload
    }
    for (const listener of store.listeners) listener()
  },
  subscribe(listener: () => void) {
    store.listeners.add(listener)
    return () => store.listeners.delete(listener)
  },
}

/**
 * The panel's tabs: one per page opened beside the chat, kept for the
 * session. The URL decides which one shows; a tab takes its name from the
 * page's title once that arrives.
 */
export function usePanelTabs() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const href = search ? `${pathname}?${search}` : pathname
  const target = useMemo(() => panelTarget(pathname), [pathname])
  const stored = useSyncExternalStore(store.subscribe, store.get, () => NONE)
  // The page showing always has its tab, even before the store hears of it.
  const tabs = useMemo(
    () => (target ? showTab(stored, target, href) : stored),
    [stored, target, href]
  )

  useEffect(() => {
    if (target) store.set(showTab(store.get(), target, href))
  }, [target, href])

  // Name the tab from the page's <title>, which arrives after its content.
  // After a navigation the title still names the page before, so wait for a
  // new one; on arrival it is already right.
  const arrived = useRef(true)
  useEffect(() => {
    if (!target) return
    const key = target.key
    const stale = arrived.current ? null : document.title
    arrived.current = false
    const name = () => {
      if (document.title === stale) return
      const title = tabTitle(document.title)
      if (!title) return
      const current = store.get()
      if (current.some((tab) => tab.key === key && tab.title !== title)) {
        store.set(
          current.map((tab) => (tab.key === key ? { ...tab, title } : tab))
        )
      }
    }
    name()
    const observer = new MutationObserver(name)
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    })
    return () => observer.disconnect()
  }, [target, href])

  /** Closes `key`; returns where to go when it was showing. */
  const close = useCallback(
    (key: string) => {
      const { tabs: rest, next } = afterClose(store.get(), key)
      store.set(rest)
      return target?.key === key ? (next ?? '/') : null
    },
    [target]
  )

  return { tabs, activeKey: target?.key ?? null, close }
}
