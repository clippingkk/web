// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const getDatabaseMock = vi.hoisted(() => vi.fn())
vi.mock('../db', () => ({ getDatabase: getDatabaseMock }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))

import { SITE_URL } from '@/lib/seo'

import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'
import { ogClipping, ogReader, ogReaderStats, ogShelfBook } from '../og/data'
import { sitemapRows, toSitemap } from '../seo/sitemap'

const pg = new PGlite()
const db = drizzle(pg, { schema })

beforeAll(async () => {
  await migratePglite(pg)
  getDatabaseMock.mockReturnValue({ db })
  await db.insert(schema.users).values([
    {
      id: 1,
      name: 'Leo',
      email: 'a@example.com',
      pwd: '',
      checked: true,
      domain: 'Leo',
    },
    { id: 2, name: 'Quiet', email: 'b@example.com', pwd: '', checked: true },
    {
      id: 3,
      name: 'Gone',
      email: 'c@example.com',
      pwd: '',
      checked: true,
      deletedAt: new Date(),
    },
  ])
  const clipping = (
    id: number,
    createdBy: number,
    bookId: string,
    content: string,
    extra: Partial<typeof schema.clippings.$inferInsert> = {}
  ) => ({
    id,
    createdBy,
    bookId,
    content,
    title: `Kindle ${bookId}`,
    dataId: `d${id}`,
    ...extra,
  })
  await db
    .insert(schema.clippings)
    .values([
      clipping(1, 1, '1084336', '真正重要的东西，用眼睛是看不见的。'),
      clipping(2, 1, '1084336', '短'),
      clipping(3, 1, '2567698', 'A private thought', { visible: false }),
      clipping(4, 1, '1084336', 'Deleted', { deletedAt: new Date() }),
      clipping(5, 1, '', 'A Kindle book Wenqu never matched'),
      clipping(6, 2, '2567698', 'Only me', { visible: false }),
      clipping(7, 3, '2567698', 'From a deleted account'),
    ])
}, 30000)
afterAll(() => pg.close())

describe('social image data', () => {
  it('finds a reader by id or by domain in any case', async () => {
    expect((await ogReader('1'))?.name).toBe('Leo')
    expect((await ogReader('leo'))?.id).toBe(1)
    expect(await ogReader('3')).toBeNull()
    expect(await ogReader('nobody')).toBeNull()
  })

  it('draws only public highlights by active readers', async () => {
    expect((await ogClipping(1))?.reader.name).toBe('Leo')
    expect(await ogClipping(3)).toBeNull()
    expect(await ogClipping(4)).toBeNull()
    expect(await ogClipping(7)).toBeNull()
  })

  it('counts a book’s public highlights and quotes a readable one', async () => {
    expect(await ogShelfBook(1, '1084336')).toEqual({
      highlights: 2,
      excerpt: '真正重要的东西，用眼睛是看不见的。',
      kindleTitle: 'Kindle 1084336',
    })
    expect((await ogShelfBook(1, '2567698')).highlights).toBe(0)
  })

  it('counts public highlights and matched books only', async () => {
    const stats = await ogReaderStats(1)
    expect(stats.highlights).toBe(3)
    expect(stats.books).toBe(1)
    expect(stats.latest?.content).toBe('A Kindle book Wenqu never matched')
    expect(await ogReaderStats(2)).toMatchObject({ highlights: 0, books: 0 })
  })
})

describe('sitemap', () => {
  it('lists public pages and nothing private', async () => {
    const urls = toSitemap(await sitemapRows()).map((entry) => entry.url)
    expect(urls).toContain(`${SITE_URL}/`)
    expect(urls).toContain(`${SITE_URL}/dash/Leo/profile`)
    expect(urls).toContain(`${SITE_URL}/dash/Leo/highlights`)
    expect(urls).toContain(`${SITE_URL}/dash/Leo/book/1084336`)
    expect(urls).toContain(`${SITE_URL}/dash/Leo/clippings/1`)
    expect(urls).toContain(`${SITE_URL}/dash/Leo/clippings/5`)
    for (const hidden of [
      '/clippings/3',
      '/clippings/4',
      '/clippings/6',
      '/clippings/7',
      '/dash/2/',
      '/dash/3/',
      '/book/2567698',
      '/book/'.concat('/'),
    ])
      expect(urls.some((url) => url.includes(hidden))).toBe(false)
  })

  it('still lists the static pages without the database', () => {
    const urls = toSitemap(null).map((entry) => entry.url)
    expect(urls).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/about`,
      `${SITE_URL}/pricing`,
      `${SITE_URL}/report/favourites`,
      `${SITE_URL}/policy/support`,
      `${SITE_URL}/policy/privacy`,
    ])
  })
})
