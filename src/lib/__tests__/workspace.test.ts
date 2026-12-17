import { describe, expect, it } from 'vitest'

import {
  afterClose,
  chatHref,
  chatIdFromPath,
  DEFAULT_LAYOUT,
  isChatPath,
  MAX_TABS,
  MENU_WIDTH,
  type PanelTab,
  panelMax,
  panelTarget,
  PANEL_WIDTH,
  parseLayout,
  serializeLayout,
  showTab,
  tabTitle,
} from '../workspace'

function tab(key: string, href = key): PanelTab {
  return { key, kind: 'page', href, title: key }
}

describe('workspace layout cookie', () => {
  it('round-trips', () => {
    const layout = { menu: 300, panel: 640, rail: true }
    expect(parseLayout(serializeLayout(layout))).toEqual(layout)
  })

  it('reads the encoded cookie value too', () => {
    const raw = encodeURIComponent(
      serializeLayout({ menu: 240, panel: 500, rail: false })
    )
    expect(parseLayout(raw)).toEqual({ menu: 240, panel: 500, rail: false })
  })

  it('keeps widths inside their bounds', () => {
    expect(parseLayout(JSON.stringify({ m: 10, p: 99999, r: 0 }))).toEqual({
      menu: MENU_WIDTH.min,
      panel: PANEL_WIDTH.max,
      rail: false,
    })
  })

  it('falls back to the default for anything else', () => {
    expect(parseLayout(undefined)).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout('not json')).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout('[1,2]')).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout(JSON.stringify({ m: 'wide' }))).toEqual(DEFAULT_LAYOUT)
  })
})

describe('panelMax', () => {
  it('leaves the chat its room', () => {
    expect(panelMax(1440, 256)).toBe(1440 - 256 - 420)
  })

  it('never goes below the panel minimum or above its maximum', () => {
    expect(panelMax(900, 256)).toBe(PANEL_WIDTH.min)
    expect(panelMax(4000, 56)).toBe(PANEL_WIDTH.max)
  })
})

describe('chat URLs', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e'

  it('gives each conversation its own path, and a new one `/`', () => {
    expect(chatHref(id)).toBe(`/chat/${id}`)
    expect(chatHref(null)).toBe('/')
  })

  it('reads the id back from the path', () => {
    expect(chatIdFromPath(`/chat/${id}`)).toBe(id)
    expect(chatIdFromPath(`/chat/${id}/`)).toBe(id)
    expect(chatIdFromPath(`/chat/${id.toUpperCase()}`)).toBe(id)
  })

  it('names no conversation for anything else', () => {
    expect(chatIdFromPath('/')).toBeNull()
    expect(chatIdFromPath('/chat/not-a-uuid')).toBeNull()
    expect(chatIdFromPath(`/chat/${id}/more`)).toBeNull()
    expect(chatIdFromPath(`/dash/leo/chat/${id}`)).toBeNull()
  })

  it('knows which paths are the chat alone', () => {
    expect(isChatPath('/')).toBe(true)
    expect(isChatPath(`/chat/${id}`)).toBe(true)
    expect(isChatPath('/chats')).toBe(false)
    expect(isChatPath('/dash/leo/home')).toBe(false)
  })
})

describe('panelTarget', () => {
  it('is null for the chat alone', () => {
    expect(panelTarget('/')).toBeNull()
    expect(panelTarget('/chat/0f8fad5b-d9cb-469f-a165-70867728950e')).toBeNull()
  })

  it('names the kind of page', () => {
    expect(panelTarget('/dash/leo/book/1084336')).toEqual({
      key: '/dash/leo/book/1084336',
      kind: 'book',
    })
    expect(panelTarget('/dash/leo/clippings/42')?.kind).toBe('clipping')
    expect(panelTarget('/dash/leo/home')?.kind).toBe('library')
    expect(panelTarget('/dash/leo/square')?.kind).toBe('square')
  })

  it('opens /dash/[user] as the library', () => {
    expect(panelTarget('/dash/leo')).toEqual({
      key: '/dash/leo/home',
      kind: 'library',
    })
  })

  it('keeps every settings page in one tab', () => {
    expect(panelTarget('/dash/leo/settings/mcp')).toEqual({
      key: '/dash/leo/settings',
      kind: 'settings',
    })
    expect(panelTarget('/dash/leo/settings/webhooks/3')?.key).toBe(
      '/dash/leo/settings'
    )
  })
})

describe('showTab', () => {
  it('adds a tab for a new page', () => {
    const tabs = showTab([], { key: '/a', kind: 'book' }, '/a')
    expect(tabs).toEqual([{ key: '/a', kind: 'book', href: '/a', title: null }])
  })

  it('returns the same strip when nothing changed', () => {
    const tabs = [tab('/a')]
    expect(showTab(tabs, { key: '/a', kind: 'page' }, '/a')).toBe(tabs)
  })

  it('moves a tab to its new URL and forgets the old title', () => {
    const tabs = [tab('/dash/leo/settings', '/dash/leo/settings/web')]
    expect(
      showTab(
        tabs,
        { key: '/dash/leo/settings', kind: 'settings' },
        '/dash/leo/settings/mcp'
      )
    ).toEqual([
      {
        key: '/dash/leo/settings',
        kind: 'page',
        href: '/dash/leo/settings/mcp',
        title: null,
      },
    ])
  })

  it('pushes out the oldest tabs past the limit', () => {
    let tabs: PanelTab[] = []
    for (let i = 0; i <= MAX_TABS; i++) {
      tabs = showTab(tabs, { key: `/${i}`, kind: 'page' }, `/${i}`)
    }
    expect(tabs).toHaveLength(MAX_TABS)
    expect(tabs[0].key).toBe('/1')
    expect(tabs.at(-1)?.key).toBe(`/${MAX_TABS}`)
  })
})

describe('afterClose', () => {
  const tabs = [tab('/a'), tab('/b'), tab('/c')]

  it('moves to the tab on the right', () => {
    expect(afterClose(tabs, '/b')).toEqual({
      tabs: [tab('/a'), tab('/c')],
      next: '/c',
    })
  })

  it('moves to the left from the last tab', () => {
    expect(afterClose(tabs, '/c').next).toBe('/b')
  })

  it('has nowhere to go after the last one', () => {
    expect(afterClose([tab('/a')], '/a')).toEqual({ tabs: [], next: null })
  })

  it('ignores a tab it does not have', () => {
    expect(afterClose(tabs, '/z')).toEqual({ tabs, next: null })
  })
})

describe('tabTitle', () => {
  it('drops the site name', () => {
    expect(tabTitle('Walden · ClippingKK')).toBe('Walden')
  })

  it('is null for the bare site name', () => {
    expect(tabTitle('ClippingKK')).toBeNull()
    expect(tabTitle('')).toBeNull()
  })
})
