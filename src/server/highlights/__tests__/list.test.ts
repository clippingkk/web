// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../db', () => ({ getDatabase: vi.fn() }))

import {
  DEFAULT_HIGHLIGHT_FILTERS,
  type HighlightFilters,
} from '@/lib/highlights'

import { getDatabase } from '../../db'
import { migratePglite } from '../../db/__tests__/pglite'
import * as schema from '../../db/schema'
import { highlightBooks, highlightStats, listHighlights } from '../list'

const pg = new PGlite()
const db = drizzle(pg, { schema })

const OWNER = 1
const VISITOR = 2

const filters = (patch: Partial<HighlightFilters> = {}) => ({
  ...DEFAULT_HIGHLIGHT_FILTERS,
  ...patch,
})

const list = (viewerId: number, patch: Partial<HighlightFilters> = {}) =>
  listHighlights({
    ownerId: OWNER,
    viewerId,
    filters: filters(patch),
    limit: 10,
    offset: 0,
  })

const ids = (page: { items: { id: number }[] }) => page.items.map((i) => i.id)

beforeAll(async () => {
  await migratePglite(pg)
}, 30000)

beforeEach(async () => {
  await pg.exec(
    'TRUNCATE clippings, reader_notes, comments, reactions RESTART IDENTITY'
  )
  vi.mocked(getDatabase).mockReturnValue({ db } as never)
  const clip = (
    n: number,
    bookId: string,
    content: string,
    createdAt: string,
    extra: Partial<typeof schema.clippings.$inferInsert> = {}
  ) => ({
    title: bookId === '100' ? 'Walden' : 'Meditations',
    content,
    bookId,
    dataId: `d${n}`,
    createdBy: OWNER,
    createdAt: new Date(createdAt),
    ...extra,
  })
  await db
    .insert(schema.clippings)
    .values([
      clip(1, '100', 'Simplify, simplify.', '2026-10-15T00:00:00Z'),
      clip(
        2,
        '200',
        'What stands in the way becomes the way.',
        '2026-11-04T00:00:00Z',
        { visible: false }
      ),
      clip(
        3,
        '100',
        'I never found the companion so companionable as solitude.',
        '2026-12-09T00:00:00Z',
        { source: 2 }
      ),
      clip(4, '', 'A highlight with no book yet.', '2026-12-10T00:00:00Z'),
      clip(5, '100', 'Deleted.', '2026-12-11T00:00:00Z', {
        deletedAt: new Date(),
      }),
      {
        ...clip(6, '100', 'Someone else’s.', '2026-12-12T00:00:00Z'),
        createdBy: VISITOR,
      },
    ])
  await db.insert(schema.readerNotes).values([
    {
      userId: OWNER,
      clippingId: 3,
      title: 'Walden',
      content: 'True in November.',
      dataId: 'n1',
    },
    {
      userId: OWNER,
      clippingId: 2,
      title: 'Meditations',
      content: 'Print this.',
      dataId: 'n2',
    },
  ])
  await db.insert(schema.comments).values([
    { belongsTo: 3, createdBy: VISITOR, content: 'Yes.' },
    { belongsTo: 3, createdBy: OWNER, content: 'Hidden.', enabled: false },
  ])
  await db.insert(schema.reactions).values([
    { symbol: '♥', creator: VISITOR, target: 0, targetId: 3 },
    { symbol: '♥', creator: OWNER, target: 0, targetId: 3 },
    { symbol: '✦', creator: VISITOR, target: 0, targetId: 3 },
  ])
})

describe('listHighlights', () => {
  it('gives the owner every highlight, newest first, with notes', async () => {
    const page = await list(OWNER)
    expect(page.total).toBe(4)
    expect(ids(page)).toEqual([4, 3, 2, 1])
    const walden = page.items[1]
    expect(walden).toMatchObject({
      source: 'weread',
      note: 'True in November.',
      comments: 1,
      reactions: [
        { symbol: '♥', count: 2, mine: true },
        { symbol: '✦', count: 1, mine: false },
      ],
    })
  })

  it('shows anyone else public highlights only, never a note', async () => {
    const page = await list(VISITOR, { visibility: 'private', withNote: true })
    expect(ids(page)).toEqual([4, 3, 1])
    expect(page.items.every((i) => i.note === null)).toBe(true)
    expect(page.items[1].reactions[0].mine).toBe(true)
    expect(ids(await list(0))).toEqual([4, 3, 1])
  })

  it('filters by book, visibility, notes and search', async () => {
    expect(ids(await list(OWNER, { book: '100' }))).toEqual([3, 1])
    expect(ids(await list(OWNER, { visibility: 'private' }))).toEqual([2])
    expect(ids(await list(OWNER, { visibility: 'public' }))).toEqual([4, 3, 1])
    expect(ids(await list(OWNER, { withNote: true }))).toEqual([3, 2])
    expect(ids(await list(OWNER, { q: 'SOLITUDE' }))).toEqual([3])
    const page = await list(OWNER, { q: 'way', book: '100' })
    expect(page).toEqual({ total: 0, items: [] })
  })

  it('sorts oldest first, or by book with the biggest book first', async () => {
    expect(ids(await list(OWNER, { sort: 'oldest' }))).toEqual([1, 2, 3, 4])
    expect(ids(await list(OWNER, { sort: 'book' }))).toEqual([3, 1, 4, 2])
  })

  it('pages with limit and offset', async () => {
    const page = await listHighlights({
      ownerId: OWNER,
      viewerId: OWNER,
      filters: filters(),
      limit: 2,
      offset: 2,
    })
    expect(page.total).toBe(4)
    expect(ids(page)).toEqual([2, 1])
  })
})

describe('highlightBooks', () => {
  it('lists matched books, most highlights first', async () => {
    expect(await highlightBooks(OWNER, OWNER)).toEqual([
      { doubanId: '100', title: 'Walden', count: 2 },
      { doubanId: '200', title: 'Meditations', count: 1 },
    ])
    expect(await highlightBooks(OWNER, VISITOR)).toEqual([
      { doubanId: '100', title: 'Walden', count: 2 },
    ])
  })
})

describe('highlightStats', () => {
  it('counts this month and year in the reader’s time zone', async () => {
    const now = new Date('2026-12-17T07:00:00Z')
    expect(await highlightStats(OWNER, OWNER, 'UTC', now)).toEqual({
      total: 4,
      thisMonth: 2,
      thisYear: 4,
      books: 2,
      booksThisYear: 2,
      notes: 2,
      private: 1,
    })
    expect(await highlightStats(OWNER, VISITOR, 'UTC', now)).toEqual({
      total: 3,
      thisMonth: 2,
      thisYear: 3,
      books: 1,
      booksThisYear: 1,
      notes: null,
      private: null,
    })
  })
})
