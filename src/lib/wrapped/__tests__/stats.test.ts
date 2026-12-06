import { describe, expect, it } from 'vitest'

import { buildShelf, authorName } from '../shelf'
import {
  buildWrapped,
  safeTimeZone,
  wrappedWindow,
  type WrappedRow,
} from '../stats'
import { toWrappedView, wrappedPages } from '../view'

let nextId = 1
const row = (
  at: string,
  bookId = '1000001',
  length = 40,
  title = 'Kindle title'
): WrappedRow => ({
  id: nextId++,
  bookId,
  title,
  createdAt: new Date(at),
  length,
})

describe('safeTimeZone', () => {
  it('keeps a zone Intl knows and falls back to UTC', () => {
    expect(safeTimeZone('Asia/Shanghai')).toBe('Asia/Shanghai')
    expect(safeTimeZone('Mars/Olympus')).toBe('UTC')
    expect(safeTimeZone('')).toBe('UTC')
    expect(safeTimeZone(undefined)).toBe('UTC')
    expect(safeTimeZone('A'.repeat(200))).toBe('UTC')
  })
})

describe('buildWrapped', () => {
  it('counts days, months and weekdays in the reader’s time zone', () => {
    const rows = [
      // 23:30 UTC on Dec 31 2025 is already Jan 1 2026 in Shanghai.
      row('2025-12-31T23:30:00Z'),
      // Monday Jan 5 in UTC, Tuesday Jan 6 in Shanghai.
      row('2026-01-05T17:00:00Z'),
      // 20:00 UTC on Dec 31 2026 is Jan 1 2027 in Shanghai: next year's.
      row('2026-12-31T20:00:00Z'),
    ]
    const shanghai = buildWrapped(rows, 2026, 'Asia/Shanghai')
    expect(shanghai.highlights).toBe(2)
    expect(shanghai.months[0]).toBe(2)
    expect(shanghai.months[11]).toBe(0)
    // Thursday Jan 1 and Tuesday Jan 6, Monday first.
    expect(shanghai.weekdays).toEqual([0, 1, 0, 1, 0, 0, 0])

    const utc = buildWrapped(rows, 2026, 'UTC')
    expect(utc.highlights).toBe(2)
    expect(utc.months[0]).toBe(1)
    expect(utc.months[11]).toBe(1)
    expect(utc.weekdays).toEqual([1, 0, 0, 1, 0, 0, 0])
  })

  it('fetches a window wide enough for every time zone', () => {
    const { from, to } = wrappedWindow(2026)
    expect(from.toISOString()).toBe('2025-12-31T10:00:00.000Z')
    expect(to.toISOString()).toBe('2027-01-01T12:00:00.000Z')
  })

  it('ranks books, keeping unmatched ones apart by title', () => {
    const stats = buildWrapped(
      [
        row('2026-03-01T10:00:00Z', '1000001'),
        row('2026-03-02T10:00:00Z', '1000002'),
        row('2026-03-03T10:00:00Z', '1000002'),
        row('2026-03-04T10:00:00Z', '0', 40, 'Loose pages'),
        row('2026-03-05T10:00:00Z', '', 40, 'Other pages'),
      ],
      2026,
      'UTC'
    )
    expect(stats.books.map((b) => [b.doubanId, b.title, b.count])).toEqual([
      ['1000002', 'Kindle title', 2],
      ['1000001', 'Kindle title', 1],
      [null, 'Loose pages', 1],
      [null, 'Other pages', 1],
    ])
    expect(stats.books[0]).toMatchObject({
      firstDay: '2026-03-02',
      lastDay: '2026-03-03',
    })
  })

  it('finds the longest run of days and the busiest day', () => {
    const stats = buildWrapped(
      [
        row('2026-02-01T10:00:00Z'),
        row('2026-02-02T10:00:00Z'),
        // a gap, then three days running
        row('2026-02-10T10:00:00Z'),
        row('2026-02-11T10:00:00Z', '1000002'),
        row('2026-02-11T11:00:00Z', '1000003'),
        row('2026-02-11T12:00:00Z', '1000003'),
        row('2026-02-12T10:00:00Z'),
      ],
      2026,
      'UTC'
    )
    expect(stats.activeDays).toBe(5)
    expect(stats.streak).toEqual({
      days: 3,
      from: '2026-02-10',
      to: '2026-02-12',
    })
    expect(stats.busiestDay).toEqual({ date: '2026-02-11', count: 3, books: 2 })
  })

  it('picks quotable passages, one a book before a second from any', () => {
    const rows = [
      row('2026-04-01T10:00:00Z', '1000001', 80),
      row('2026-04-02T10:00:00Z', '1000001', 90),
      row('2026-04-03T10:00:00Z', '1000001', 2000),
      row('2026-04-04T10:00:00Z', '1000002', 60),
      row('2026-04-05T10:00:00Z', '1000003', 5),
    ]
    const stats = buildWrapped(rows, 2026, 'UTC')
    const bookOf = new Map(rows.map((r) => [r.id, r.bookId]))
    expect(stats.passageIds).toHaveLength(3)
    expect(stats.passageIds.slice(0, 2).map((id) => bookOf.get(id))).toEqual([
      '1000001',
      '1000002',
    ])
    // Too long and too short never make it.
    expect(stats.passageIds).not.toContain(rows[2].id)
    expect(stats.passageIds).not.toContain(rows[4].id)
    // The same report always picks the same passages.
    expect(buildWrapped(rows, 2026, 'UTC').passageIds).toEqual(stats.passageIds)
  })

  it('is empty for a year without highlights', () => {
    const stats = buildWrapped([row('2025-06-01T00:00:00Z')], 2026, 'UTC')
    expect(stats).toMatchObject({
      highlights: 0,
      books: [],
      activeDays: 0,
      streak: null,
      busiestDay: null,
      passageIds: [],
    })
  })
})

describe('buildShelf', () => {
  const book = (doubanId: string | null, count: number) => ({
    key: doubanId ? `d:${doubanId}` : 't:Loose',
    doubanId,
    title: 'Kindle title',
    count,
    firstDay: '2026-01-01',
    lastDay: '2026-01-02',
  })
  const meta = (over: Record<string, unknown>) => ({
    title: 'Book',
    author: '',
    rating: 0,
    pubdate: '',
    totalPages: 0,
    tags: [] as string[],
    ...over,
  })

  it('adds up what Wenqu knows about the year’s books', () => {
    const shelf = buildShelf(
      [
        book('1000001', 30),
        book('1000002', 20),
        book('1000003', 25),
        book(null, 9),
      ],
      new Map([
        [
          '1000001',
          meta({
            title: 'East of Eden',
            author: '[美] John Steinbeck',
            rating: 9.1,
            pubdate: '1952-9',
            totalPages: 601,
            tags: ['Fiction', 'Classics', 'East of Eden'],
          }),
        ],
        [
          '1000002',
          meta({
            title: 'The Pearl',
            author: 'John Steinbeck',
            rating: 8.1,
            pubdate: '1947',
            totalPages: 96,
            tags: ['Fiction'],
          }),
        ],
        [
          '1000003',
          meta({
            title: 'Why Nations Fail',
            author: 'Daron Acemoglu',
            pubdate: '2012-03-20',
            tags: ['Economics', ' Fiction '],
          }),
        ],
      ])
    )
    expect(shelf.known).toBe(3)
    // Two books by one author outweigh the single most-highlighted book.
    expect(shelf.author).toEqual({
      name: 'John Steinbeck',
      highlights: 50,
      books: 2,
    })
    expect(shelf.pages).toEqual({
      total: 697,
      longest: { title: 'East of Eden', pages: 601 },
    })
    // The unrated book is left out of the average instead of dragging it down.
    expect(shelf.rating).toEqual({
      average: 8.6,
      rated: 2,
      top: { title: 'East of Eden', rating: 9.1 },
    })
    expect(shelf.published).toEqual({
      oldest: { title: 'The Pearl', year: 1947 },
      newest: { title: 'Why Nations Fail', year: 2012 },
    })
    expect(shelf.tags).toEqual(['Fiction', 'Classics', 'Economics'])
  })

  it('reports nothing it cannot back up', () => {
    const shelf = buildShelf([book('1000001', 3), book(null, 2)], new Map())
    expect(shelf).toEqual({
      known: 0,
      author: null,
      pages: null,
      rating: null,
      published: null,
      tags: [],
    })
  })

  it('drops the country marker in front of an author', () => {
    expect(authorName('[美]约翰·斯坦贝克')).toBe('约翰·斯坦贝克')
    expect(authorName('（英） 乔治·奥威尔')).toBe('乔治·奥威尔')
    expect(authorName('秦晖')).toBe('秦晖')
  })
})

describe('toWrappedView', () => {
  const stats = buildWrapped(
    [
      row('2026-05-01T10:00:00Z', '1000001'),
      row('2026-05-02T10:00:00Z', '1000001'),
      row('2026-05-03T10:00:00Z', '0', 40, 'Loose pages'),
    ],
    2026,
    'UTC'
  )
  const owner = { id: 1, name: 'Ada', avatar: '', slug: 'ada' }
  const wenqu = new Map([
    [
      '1000001',
      {
        title: 'East of Eden',
        author: '[美] John Steinbeck',
        press: 'Viking',
        pubdate: '1952-9',
        rating: 9.1,
        totalPages: 601,
        image: 'https://img.example/eden.jpg',
        tags: ['Fiction'],
      } as never,
    ],
  ])

  it('names books from Wenqu and falls back to the Kindle title', () => {
    const view = toWrappedView({
      owner,
      isOwner: true,
      stats,
      history: [
        { year: 2025, count: 10 },
        // The UTC count for the report's year gives way to the local one.
        { year: 2026, count: 99 },
      ],
      passages: [
        { id: 7, content: 'A line.', bookKey: 'd:1000001', day: '2026-05-01' },
        { id: 8, content: 'Gone.', bookKey: 'd:404', day: '2026-05-01' },
      ],
      wenqu,
    })
    expect(
      view.topBooks.map((b) => [b.name, b.author, b.publishedYear])
    ).toEqual([
      ['East of Eden', 'John Steinbeck', '1952'],
      ['Loose pages', '', ''],
    ])
    expect(view.topBooks[0].cover?.image).toBe('https://img.example/eden.jpg')
    expect(view.topBooks[1].cover).toBeNull()
    expect(view.history).toEqual([
      { year: 2025, count: 10 },
      { year: 2026, count: 3 },
    ])
    expect(view.previous).toEqual({ year: 2025, count: 10 })
    expect(view.allTime).toBe(13)
    expect(view.passages).toEqual([
      {
        id: 7,
        content: 'A line.',
        day: '2026-05-01',
        book: 'East of Eden',
        author: 'John Steinbeck',
      },
    ])
  })

  it('leaves out the pages that would have nothing to say', () => {
    const full = toWrappedView({
      owner,
      isOwner: true,
      stats,
      history: [],
      passages: [
        { id: 7, content: 'A line.', bookKey: 'd:1000001', day: '2026-05-01' },
      ],
      wenqu,
    })
    expect(wrappedPages(full)).toEqual([
      'cover',
      'numbers',
      'rhythm',
      'book',
      'top',
      'shelf',
      'habits',
      'passage',
      'summary',
    ])
    const bare = toWrappedView({
      owner,
      isOwner: false,
      stats: buildWrapped([row('2026-05-01T10:00:00Z', '0', 5)], 2026, 'UTC'),
      history: [],
      passages: [],
      wenqu: new Map(),
    })
    expect(wrappedPages(bare)).toEqual([
      'cover',
      'numbers',
      'rhythm',
      'book',
      'habits',
      'summary',
    ])
  })
})
