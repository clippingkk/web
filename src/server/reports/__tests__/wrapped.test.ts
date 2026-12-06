// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// No imports inside vi.hoisted: see resolvers-visibility.test.ts.
const getDatabaseMock = vi.hoisted(() => vi.fn())
vi.mock('../../db', () => ({ getDatabase: getDatabaseMock }))

import { migratePglite } from '../../db/__tests__/pglite'
import * as schema from '../../db/schema'
import { loadWrapped } from '../wrapped'

const OWNER = 1
const OTHER = 2
const GONE = 3

const pg = new PGlite()
const db = drizzle(pg, { schema })

beforeAll(async () => {
  await migratePglite(pg)
  getDatabaseMock.mockReturnValue({ db })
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
  const rows: [string, number, string, boolean, string, string?][] = [
    // name, creator, book, visible, createdAt, deletedAt
    ['a1', OWNER, '1000001', true, '2026-01-05T09:00:00Z'],
    ['a2', OWNER, '1000001', true, '2026-01-06T09:00:00Z'],
    ['private', OWNER, '1000002', false, '2026-01-07T09:00:00Z'],
    ['deleted', OWNER, '1000002', true, '2026-01-08T09:00:00Z', 'x'],
    ['lastYear', OWNER, '1000001', true, '2025-06-01T09:00:00Z'],
    // Already 2027 in Shanghai, still 2026 in UTC.
    ['newYearsEve', OWNER, '1000001', true, '2026-12-31T20:00:00Z'],
    ['someoneElse', OTHER, '1000001', true, '2026-02-01T09:00:00Z'],
  ]
  for (const [name, createdBy, bookId, visible, at, deleted] of rows) {
    await db.insert(schema.clippings).values({
      title: 'Kindle title',
      content: `A passage long enough to quote, called ${name}.`,
      bookId,
      dataId: name,
      createdBy,
      visible,
      createdAt: new Date(at),
      deletedAt: deleted ? new Date() : null,
    })
  }
})

afterAll(() => pg.close())

const load = (viewerId: number, timeZone = 'UTC', year = 2026) =>
  loadWrapped({ userId: OWNER, viewerId, year, timeZone })

describe('loadWrapped', () => {
  it('counts the owner’s private highlights only for the owner', async () => {
    const own = await load(OWNER)
    expect(own?.stats.highlights).toBe(4)
    expect(own?.stats.books.map((b) => [b.doubanId, b.count])).toEqual([
      ['1000001', 3],
      ['1000002', 1],
    ])

    for (const viewer of [OTHER, 0]) {
      const seen = await load(viewer)
      expect(seen?.stats.highlights).toBe(3)
      expect(seen?.stats.books.map((b) => b.doubanId)).toEqual(['1000001'])
      expect(seen?.passages.some((p) => p.content.includes('private'))).toBe(
        false
      )
    }
  })

  it('never counts deleted highlights or another reader’s', async () => {
    const report = await load(OWNER)
    const text = report?.passages.map((p) => p.content).join('\n') ?? ''
    expect(text).not.toContain('deleted')
    expect(text).not.toContain('someoneElse')
  })

  it('draws the year’s edges in the reader’s time zone', async () => {
    const utc = await load(OWNER, 'UTC')
    const shanghai = await load(OWNER, 'Asia/Shanghai')
    expect(utc?.stats.months[11]).toBe(1)
    expect(shanghai?.stats.months[11]).toBe(0)
    expect(shanghai?.stats.highlights).toBe(3)
    const next = await load(OWNER, 'Asia/Shanghai', 2027)
    expect(next?.stats.highlights).toBe(1)
  })

  it('returns the passages it picked, with their book and local day', async () => {
    const report = await load(OWNER)
    expect(report?.passages.length).toBe(report?.stats.passageIds.length)
    expect(report?.passages.length).toBeGreaterThan(0)
    const keys = new Set(report?.stats.books.map((b) => b.key))
    for (const passage of report?.passages ?? []) {
      expect(keys.has(passage.bookKey)).toBe(true)
      expect(passage.day).toMatch(/^2026-\d{2}-\d{2}$/)
    }
  })

  it('lists every year with visible highlights, oldest first', async () => {
    expect((await load(OWNER))?.history).toEqual([
      { year: 2025, count: 1 },
      { year: 2026, count: 4 },
    ])
    expect((await load(0))?.history).toEqual([
      { year: 2025, count: 1 },
      { year: 2026, count: 3 },
    ])
  })

  it('counts every year in the reader’s zone, so no highlight is counted twice', async () => {
    // New Year's Eve in UTC is already 2027 in Shanghai.
    const shanghai = await load(OWNER, 'Asia/Shanghai', 2027)
    expect(shanghai?.stats.highlights).toBe(1)
    expect(shanghai?.history).toEqual([
      { year: 2025, count: 1 },
      { year: 2026, count: 3 },
      { year: 2027, count: 1 },
    ])
    const total = (rows: { count: number }[] = []) =>
      rows.reduce((sum, row) => sum + row.count, 0)
    expect(total(shanghai?.history)).toBe(total((await load(OWNER))?.history))
  })

  it('has no report for a reader who is gone or never existed', async () => {
    expect(
      await loadWrapped({
        userId: GONE,
        viewerId: 0,
        year: 2026,
        timeZone: 'UTC',
      })
    ).toBeNull()
    expect(
      await loadWrapped({
        userId: 999,
        viewerId: 0,
        year: 2026,
        timeZone: 'UTC',
      })
    ).toBeNull()
  })
})
