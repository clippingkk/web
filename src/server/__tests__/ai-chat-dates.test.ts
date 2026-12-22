// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../db', () => ({ getDatabase: vi.fn() }))
vi.mock('../mcp/books', () => ({ booksByDoubanIds: async () => new Map() }))

import { dayStart, searchLibrary } from '../ai/chat/library'
import { getDatabase } from '../db'
import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'

describe('dayStart', () => {
  it.each([
    ['an ordinary day', '2026-12-22', 'Asia/Shanghai', '2026-12-21T16:00Z'],
    ['UTC', '2026-12-22', 'UTC', '2026-12-22T00:00Z'],
    // The offset changes between local midnight and midnight UTC.
    ['clocks forward', '2026-10-04', 'Australia/Sydney', '2026-10-03T14:00Z'],
    ['the day after', '2026-10-05', 'Australia/Sydney', '2026-10-04T13:00Z'],
    ['clocks back', '2026-04-05', 'Australia/Sydney', '2026-04-04T13:00Z'],
    ['clocks forward', '2026-09-27', 'Pacific/Auckland', '2026-09-26T12:00Z'],
    ['clocks forward', '2026-03-08', 'America/New_York', '2026-03-08T05:00Z'],
    // Midnight itself is skipped, so the day starts at 01:00.
    ['no midnight', '2026-04-24', 'Africa/Cairo', '2026-04-23T22:00Z'],
  ])('%s: %s in %s', (_, day, timeZone, expected) => {
    expect(dayStart(day, timeZone)).toEqual(new Date(expected))
  })
})

describe('searchLibrary by day', () => {
  const pg = new PGlite()
  const db = drizzle(pg, { schema })

  beforeAll(async () => {
    await migratePglite(pg)
    vi.mocked(getDatabase).mockReturnValue({ db } as never)
    await db.insert(schema.users).values({
      name: 'Reader',
      email: 'reader@example.com',
      pwd: '',
      checked: true,
      domain: 'reader',
    })
    const highlight = (content: string, createdAt: string) => ({
      title: 'Letters to a Young Poet',
      content,
      bookId: '0',
      dataId: content,
      createdBy: 1,
      createdAt: new Date(createdAt),
    })
    await db
      .insert(schema.clippings)
      .values([
        highlight('23:30 the day before', '2026-10-03T13:30:00Z'),
        highlight('00:30 on the day', '2026-10-03T14:30:00Z'),
        highlight('23:30 on the day', '2026-10-04T12:30:00Z'),
        highlight('00:30 the day after', '2026-10-04T13:30:00Z'),
      ])
  }, 30000)
  afterAll(() => pg.close())

  it('returns exactly the highlights of a day the clocks change', async () => {
    const found = await searchLibrary(
      { userId: 1, url: (path) => path, timeZone: 'Australia/Sydney' },
      { from: '2026-10-04', to: '2026-10-05', scope: 'mine', limit: 10 }
    )
    expect(JSON.stringify(found)).toContain('00:30 on the day')
    expect(JSON.stringify(found)).toContain('23:30 on the day')
    expect(JSON.stringify(found)).not.toContain('the day before')
    expect(JSON.stringify(found)).not.toContain('the day after')
  })
})
