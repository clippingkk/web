import { describe, expect, it } from 'vitest'

import {
  formatMonthKey,
  groupHighlights,
  type HighlightItem,
  highlightSearchParams,
  isFiltered,
  monthKey,
  parseHighlightFilters,
  parseHighlightView,
  periodStarts,
} from '../highlights'

const item = (id: number, createdAt: string, bookId = '1'): HighlightItem => ({
  id,
  content: `quote ${id}`,
  title: 'Walden',
  bookId,
  pageAt: '',
  createdAt,
  visible: true,
  source: 'kindle',
  note: null,
  comments: 0,
  reactions: [],
})

describe('parseHighlightFilters', () => {
  it('reads known values and drops the rest', () => {
    expect(
      parseHighlightFilters(
        new URLSearchParams(
          'book=1084336&vis=private&notes=1&q=%20solitude%20&sort=book'
        )
      )
    ).toEqual({
      book: '1084336',
      visibility: 'private',
      withNote: true,
      q: 'solitude',
      sort: 'book',
    })
    expect(
      parseHighlightFilters({ book: 'x; drop', vis: 'secret', sort: 'random' })
    ).toEqual({
      book: '',
      visibility: 'all',
      withNote: false,
      q: '',
      sort: 'newest',
    })
  })

  it('takes the first of repeated params and caps the query', () => {
    const filters = parseHighlightFilters({
      q: ['a'.repeat(300), 'b'],
      vis: ['public'],
    })
    expect(filters.q).toHaveLength(100)
    expect(filters.visibility).toBe('public')
  })

  it('round-trips through the query string, defaults left out', () => {
    const filters = parseHighlightFilters({ q: 'rose', notes: '1' })
    const params = highlightSearchParams(filters, 'list')
    expect(params.toString()).toBe('q=rose&notes=1&view=list')
    expect(parseHighlightFilters(params)).toEqual(filters)
    expect(parseHighlightView(params)).toBe('list')
    expect(highlightSearchParams(parseHighlightFilters({})).toString()).toBe('')
  })

  it('knows when anything narrows the list', () => {
    expect(isFiltered(parseHighlightFilters({ sort: 'oldest' }))).toBe(false)
    expect(isFiltered(parseHighlightFilters({ vis: 'public' }))).toBe(true)
  })
})

describe('groupHighlights', () => {
  it('groups runs by month in the reader’s time zone', () => {
    const items = [
      item(3, '2026-12-01T02:00:00.000Z'),
      item(2, '2026-11-30T20:00:00.000Z'),
      item(1, '2026-11-02T00:00:00.000Z'),
    ]
    expect(
      groupHighlights(items, 'newest', 'Asia/Singapore').map((g) => [
        g.key,
        g.items.map((i) => i.id),
      ])
    ).toEqual([
      ['2026-12', [3, 2]],
      ['2026-11', [1]],
    ])
    expect(groupHighlights(items, 'newest', 'UTC').map((g) => g.key)).toEqual([
      '2026-12',
      '2026-11',
    ])
    expect(groupHighlights(items, 'newest', 'UTC')[1].items).toHaveLength(2)
  })

  it('groups by book when sorted by book', () => {
    const groups = groupHighlights(
      [
        item(1, '2026-12-01T00:00:00Z', '7'),
        item(2, '2026-10-01T00:00:00Z', '7'),
        item(3, '2026-12-02T00:00:00Z', '9'),
      ],
      'book',
      'UTC'
    )
    expect(groups.map((g) => [g.kind, g.key, g.items.length])).toEqual([
      ['book', '7', 2],
      ['book', '9', 1],
    ])
  })
})

describe('months', () => {
  it('names a month in the reader’s language', () => {
    expect(formatMonthKey('2026-12', 'en')).toBe('December 2026')
    expect(formatMonthKey('2026-12', 'zh-CN')).toBe('2026年12月')
  })

  it('finds when the month and year began in a time zone', () => {
    const now = new Date('2026-12-17T07:00:00Z')
    expect(periodStarts(now, 'Asia/Singapore')).toEqual({
      month: new Date('2026-11-30T16:00:00Z'),
      year: new Date('2025-12-31T16:00:00Z'),
    })
    expect(periodStarts(now, 'America/New_York')).toEqual({
      month: new Date('2026-12-01T05:00:00Z'),
      year: new Date('2026-01-01T05:00:00Z'),
    })
    expect(monthKey('2026-12-31T20:00:00Z', 'Asia/Tokyo')).toBe('2027-01')
  })
})
