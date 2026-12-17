// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

// No imports inside vi.hoisted: see resolvers-visibility.test.ts.
const getDatabaseMock = vi.hoisted(() => vi.fn())
vi.mock('../db', () => ({ getDatabase: getDatabaseMock }))

import { bookInsights, monthsOf, spanDays } from '../books/insights'
import {
  clippingExtras,
  EXTRAS_MAX_IDS,
  parseClippingIds,
} from '../clippings/extras'
import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'

const OWNER = 1
const OTHER = 2
const GONE = 3
const ANONYMOUS = 0
const BOOK = '6082808'

const pg = new PGlite()
const db = drizzle(pg, { schema })

async function seed() {
  await db.insert(schema.users).values(
    [OWNER, OTHER, GONE].map((id) => ({
      id,
      name: `user-${id}`,
      email: `user-${id}@example.com`,
      pwd: '',
      checked: true,
      deletedAt: id === GONE ? new Date() : null,
    }))
  )
  const rows: [number, boolean, string, number][] = [
    // creator, visible, created at, source
    [OWNER, true, '2026-03-03T10:00:00Z', 1], // 1
    [OWNER, true, '2026-03-11T10:00:00Z', 2], // 2
    [OWNER, false, '2026-04-06T22:00:00Z', 1], // 3: private
    [OTHER, true, '2026-05-01T10:00:00Z', 1], // 4
    [GONE, true, '2026-05-01T10:00:00Z', 1], // 5: deleted reader
    [OWNER, true, '2025-12-30T10:00:00Z', 1], // 6: last year
  ]
  await db.insert(schema.clippings).values(
    rows.map(([createdBy, visible, createdAt, source], index) => ({
      title: 'Walden',
      content: `passage ${index + 1}`,
      bookId: BOOK,
      dataId: `clipping-${index + 1}`,
      createdBy,
      visible,
      source,
      createdAt: new Date(createdAt),
    }))
  )
  await db.insert(schema.readerNotes).values([
    {
      userId: OWNER,
      clippingId: 1,
      title: 'Walden',
      content: 'The whole book in one sentence.',
      dataId: 'note-1',
    },
    {
      userId: OWNER,
      clippingId: 3,
      title: 'Walden',
      content: 'Private thought.',
      dataId: 'note-3',
    },
  ])
  await db.insert(schema.comments).values([
    { belongsTo: 1, createdBy: OTHER, content: 'one' },
    { belongsTo: 1, createdBy: OWNER, content: 'two' },
    { belongsTo: 1, createdBy: OTHER, content: 'gone', deletedAt: new Date() },
    { belongsTo: 2, createdBy: OTHER, content: 'off', enabled: false },
  ])
  await db.insert(schema.reactions).values([
    { symbol: '❤️', creator: OTHER, target: 0, targetId: 1 },
    { symbol: '❤️', creator: OWNER, target: 0, targetId: 1 },
    { symbol: '👍', creator: OTHER, target: 0, targetId: 1 },
    {
      symbol: '👍',
      creator: OWNER,
      target: 0,
      targetId: 1,
      deletedAt: new Date(),
    },
    { symbol: '❤️', creator: OTHER, target: 1, targetId: 1 },
  ])
}

beforeAll(async () => {
  await migratePglite(pg)
}, 30000)
beforeEach(async () => {
  await pg.exec(
    'TRUNCATE users, clippings, reader_notes, comments, reactions RESTART IDENTITY'
  )
  getDatabaseMock.mockReturnValue({ db })
  await seed()
})
afterAll(() => pg.close())

describe('parseClippingIds', () => {
  it('keeps positive integers once, in order', () => {
    expect(parseClippingIds('3, 1,3,x,-2,0,1.5,7')).toEqual([3, 1, 7])
    expect(parseClippingIds(null)).toEqual([])
  })

  it('caps the list', () => {
    const many = Array.from({ length: 100 }, (_, i) => i + 1).join(',')
    expect(parseClippingIds(many)).toHaveLength(EXTRAS_MAX_IDS)
  })
})

describe('clippingExtras', () => {
  it('gives the owner their note, counts and reactions', async () => {
    const [first, second] = await clippingExtras([1, 2], OWNER)
    expect(first).toEqual({
      id: 1,
      source: 'kindle',
      note: 'The whole book in one sentence.',
      commentsCount: 2,
      reactions: [
        { symbol: '❤️', count: 2, done: true },
        { symbol: '👍', count: 1, done: false },
      ],
    })
    expect(second).toMatchObject({
      id: 2,
      source: 'weread',
      note: null,
      commentsCount: 0,
      reactions: [],
    })
  })

  it('never shows another reader’s Kindle note', async () => {
    const [first] = await clippingExtras([1], OTHER)
    expect(first.note).toBeNull()
    expect(first.reactions[0]).toEqual({ symbol: '❤️', count: 2, done: true })
  })

  it('leaves out private clippings for everyone but the owner', async () => {
    expect((await clippingExtras([3, 1], OTHER)).map((e) => e.id)).toEqual([1])
    expect((await clippingExtras([3, 1], ANONYMOUS)).map((e) => e.id)).toEqual([
      1,
    ])
    const [own] = await clippingExtras([3], OWNER)
    expect(own.note).toBe('Private thought.')
  })

  it('answers in the order asked', async () => {
    expect((await clippingExtras([2, 1], OWNER)).map((e) => e.id)).toEqual([
      2, 1,
    ])
  })
})

describe('bookInsights', () => {
  it('describes the owner’s year with the book', async () => {
    const insights = await bookInsights({
      doubanId: BOOK,
      ownerId: OWNER,
      viewerId: OWNER,
    })
    expect(insights.year).toBe(2026)
    expect(insights.months).toEqual([0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(insights.firstAt).toBe('2025-12-30T10:00:00.000Z')
    expect(insights.lastAt).toBe('2026-04-06T22:00:00.000Z')
    expect(insights.spanDays).toBe(98)
    // the deleted reader and private highlights don't count
    expect(insights.readers).toBe(2)
  })

  it('shows another reader only the public highlights', async () => {
    const insights = await bookInsights({
      doubanId: BOOK,
      ownerId: OWNER,
      viewerId: OTHER,
    })
    expect(insights.months).toEqual([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(insights.lastAt).toBe('2026-03-11T10:00:00.000Z')
  })

  it('is empty for a book with no highlights', async () => {
    const insights = await bookInsights({
      doubanId: '1',
      ownerId: OWNER,
      viewerId: OWNER,
    })
    expect(insights).toMatchObject({
      year: null,
      firstAt: null,
      spanDays: 0,
      readers: 0,
    })
  })
})

describe('helpers', () => {
  it('counts both ends of a span', () => {
    const day = (s: string) => new Date(s)
    expect(
      spanDays(day('2026-03-03T23:00:00Z'), day('2026-03-03T01:00:00Z'))
    ).toBe(1)
    expect(
      spanDays(day('2026-03-03T23:00:00Z'), day('2026-04-06T01:00:00Z'))
    ).toBe(35)
    expect(spanDays(null, null)).toBe(0)
  })

  it('buckets months of one year', () => {
    expect(
      monthsOf(2026, [
        { month: '2026-01', total: 3 },
        { month: '2025-01', total: 9 },
        { month: '2026-12', total: 1 },
      ])
    ).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  })
})
