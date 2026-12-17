/**
 * The signed-in app is three columns: the menu, the chat and the panel where
 * books, highlights and settings open (docs/workspace.md). This file holds the
 * rules both the server and the browser need: the column sizes kept in a
 * cookie, and how a page in the panel becomes a tab.
 */

import type { Route } from 'next'

export const WORKSPACE_COOKIE = 'ck-workspace'

/** The menu: dragged between min and max, or folded to an icon rail. */
export const MENU_WIDTH = { min: 208, max: 380, initial: 256, rail: 56 }
/** The panel. Its upper bound also leaves the chat CHAT_MIN_WIDTH. */
export const PANEL_WIDTH = { min: 340, max: 960, initial: 520 }
export const CHAT_MIN_WIDTH = 420

export type WorkspaceLayout = {
  menu: number
  panel: number
  /** The menu is folded to its icon rail. */
  rail: boolean
}

export const DEFAULT_LAYOUT: WorkspaceLayout = {
  menu: MENU_WIDTH.initial,
  panel: PANEL_WIDTH.initial,
  rail: false,
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function width(raw: unknown, bounds: { min: number; max: number }) {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.round(clamp(raw, bounds.min, bounds.max))
    : null
}

/** The cookie as written by `serializeLayout`; anything else is the default. */
export function parseLayout(raw: string | undefined | null): WorkspaceLayout {
  if (!raw) return DEFAULT_LAYOUT
  try {
    const value: unknown = JSON.parse(
      raw.startsWith('%') ? decodeURIComponent(raw) : raw
    )
    if (!value || typeof value !== 'object') return DEFAULT_LAYOUT
    const { m, p, r } = value as Record<string, unknown>
    return {
      menu: width(m, MENU_WIDTH) ?? DEFAULT_LAYOUT.menu,
      panel: width(p, PANEL_WIDTH) ?? DEFAULT_LAYOUT.panel,
      rail: r === 1,
    }
  } catch {
    return DEFAULT_LAYOUT
  }
}

export function serializeLayout(layout: WorkspaceLayout) {
  return JSON.stringify({
    m: Math.round(layout.menu),
    p: Math.round(layout.panel),
    r: layout.rail ? 1 : 0,
  })
}

/** The widest the panel may be with this window and menu. */
export function panelMax(windowWidth: number, menuWidth: number) {
  return clamp(
    windowWidth - menuWidth - CHAT_MIN_WIDTH,
    PANEL_WIDTH.min,
    PANEL_WIDTH.max
  )
}

export type PanelKind =
  | 'book'
  | 'clipping'
  | 'library'
  | 'settings'
  | 'square'
  | 'upload'
  | 'unchecked'
  | 'comments'
  | 'profile'
  | 'highlights'
  | 'admin'
  | 'page'

const KINDS: Record<string, PanelKind> = {
  book: 'book',
  clippings: 'clipping',
  home: 'library',
  settings: 'settings',
  square: 'square',
  upload: 'upload',
  unchecked: 'unchecked',
  comments: 'comments',
  profile: 'profile',
  highlights: 'highlights',
  admin: 'admin',
}

export type PanelTarget = {
  /** Pages with the same key share a tab: every settings page is one tab. */
  key: string
  kind: PanelKind
}

const CHAT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A conversation's id: a lowercase UUID the browser made for it. */
export function isChatId(value: string | null | undefined): value is string {
  return !!value && CHAT_ID.test(value)
}

/** A conversation's own URL, or `/` for a new one. */
export function chatHref(id: string | null): Route {
  return (id ? `/chat/${id}` : '/') as Route
}

/**
 * The conversation a chat URL names: `/chat/<id>`. `/` and anything that
 * isn't a chat URL name none.
 */
export function chatIdFromPath(pathname: string): string | null {
  const match = /^\/chat\/([^/]+)\/?$/.exec(pathname)
  return match && isChatId(match[1]) ? match[1].toLowerCase() : null
}

/** `/` and `/chat/<id>` show the chat alone; every other page opens beside it. */
export function isChatPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  return path === '' || path === '/chat' || path.startsWith('/chat/')
}

/**
 * What a URL shows in the panel, or null for `/` and `/chat/<id>` (the chat
 * alone). Every
 * settings page shares one tab, so stepping through them doesn't fill the
 * strip; any other page is a tab of its own.
 */
export function panelTarget(pathname: string): PanelTarget | null {
  if (isChatPath(pathname)) return null
  const path = pathname.replace(/\/+$/, '')
  const parts = path.split('/').filter(Boolean)
  if (parts[0] !== 'dash' || parts.length < 2) {
    return { key: path, kind: 'page' }
  }
  const kind = KINDS[parts[2] ?? 'home'] ?? 'page'
  if (kind === 'settings') {
    return { key: `/dash/${parts[1]}/settings`, kind }
  }
  return { key: parts.length === 2 ? `${path}/home` : path, kind }
}

export type PanelTab = {
  key: string
  kind: PanelKind
  /** The last URL shown in this tab, with its query. */
  href: string
  title: string | null
}

/** Tabs past this many push out the oldest ones that aren't showing. */
export const MAX_TABS = 8

/** The strip after `href` shows: its tab comes forward or is added. */
export function showTab(
  tabs: readonly PanelTab[],
  target: PanelTarget,
  href: string
): PanelTab[] {
  const found = tabs.find((tab) => tab.key === target.key)
  if (found) {
    if (found.href === href) return tabs as PanelTab[]
    return tabs.map((tab) =>
      tab.key === target.key ? { ...tab, href, title: null } : tab
    )
  }
  const next = [...tabs, { ...target, href, title: null }]
  while (next.length > MAX_TABS) next.shift()
  return next
}

/** Where to go when the tab `key` closes: a neighbour, or the chat alone. */
export function afterClose(
  tabs: readonly PanelTab[],
  key: string
): { tabs: PanelTab[]; next: string | null } {
  const index = tabs.findIndex((tab) => tab.key === key)
  if (index === -1) return { tabs: tabs as PanelTab[], next: null }
  const rest = tabs.filter((tab) => tab.key !== key)
  const neighbour = rest[index] ?? rest[index - 1] ?? null
  return { tabs: rest, next: neighbour?.href ?? null }
}

/** `Walden · ClippingKK` → `Walden`. */
export function tabTitle(documentTitle: string) {
  const title = documentTitle.replace(/\s*·\s*ClippingKK\s*$/, '').trim()
  return title && title !== 'ClippingKK' ? title : null
}
