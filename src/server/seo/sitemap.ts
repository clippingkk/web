import 'server-only'
import { and, desc, eq, isNull, max, sql } from 'drizzle-orm'
import type { MetadataRoute } from 'next'
import { cacheLife, cacheTag } from 'next/cache'

import { absoluteUrl } from '@/lib/seo'
import { activeClipping } from '@/server/clippings/queries'
import { getDatabase } from '@/server/db'
import { clippings, users } from '@/server/db/schema'
import { bookHref, clippingHref, dashHref } from '@/utils/profile.utils'

/**
 * One sitemap holds at most 50,000 URLs. These limits keep the public pages
 * search engines most want (the newest highlights, the busiest readers and
 * their books) well under it.
 */
export const SITEMAP_LIMITS = {
  readers: 3000,
  books: 10000,
  clippings: 30000,
} as const

/** Public pages that exist without any reader. */
const STATIC_PAGES: {
  path: string
  changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority: number
}[] = [
  { path: '/', changeFrequency: 'daily', priority: 1 },
  { path: '/about', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/pricing', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/report/favourites', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/policy/support', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/policy/privacy', changeFrequency: 'yearly', priority: 0.3 },
]

const db = () => getDatabase().db
const publicClipping = and(activeClipping, eq(clippings.visible, true))
const activeUser = isNull(users.deletedAt)
/** Book ids Wenqu can resolve; Kindle titles it couldn't match have no page. */
const hasBook = sql`char_length(${clippings.bookId}) > 3`

/** Only public highlights by readers who still have an account. */
export async function sitemapRows() {
  const [readers, books, recent] = await Promise.all([
    db()
      .select({
        id: users.id,
        domain: users.domain,
        updatedAt: max(clippings.updatedAt),
      })
      .from(clippings)
      .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
      .where(publicClipping)
      .groupBy(users.id, users.domain)
      .orderBy(sql`count(*) desc`, users.id)
      .limit(SITEMAP_LIMITS.readers),
    db()
      .select({
        id: users.id,
        domain: users.domain,
        bookId: clippings.bookId,
        updatedAt: max(clippings.updatedAt),
      })
      .from(clippings)
      .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
      .where(and(publicClipping, hasBook))
      .groupBy(users.id, users.domain, clippings.bookId)
      .orderBy(sql`max(${clippings.updatedAt}) desc`)
      .limit(SITEMAP_LIMITS.books),
    db()
      .select({
        id: clippings.id,
        userId: users.id,
        domain: users.domain,
        updatedAt: clippings.updatedAt,
      })
      .from(clippings)
      .innerJoin(users, and(eq(users.id, clippings.createdBy), activeUser))
      .where(publicClipping)
      .orderBy(desc(clippings.id))
      .limit(SITEMAP_LIMITS.clippings),
  ])
  return { readers, books, recent }
}

type Rows = Awaited<ReturnType<typeof sitemapRows>>

const date = (value: Date | string | null) =>
  value ? new Date(value) : undefined

/** The sitemap's entries for a set of rows. Pure, for tests. */
export function toSitemap(rows: Rows | null): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((page) => ({
    url: absoluteUrl(page.path),
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }))
  if (!rows) return entries
  for (const reader of rows.readers) {
    const user = { id: reader.id, domain: reader.domain }
    const lastModified = date(reader.updatedAt)
    entries.push(
      {
        url: absoluteUrl(dashHref(user, 'profile')),
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.6,
      },
      {
        url: absoluteUrl(dashHref(user, 'highlights')),
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.5,
      }
    )
  }
  for (const book of rows.books) {
    entries.push({
      url: absoluteUrl(
        bookHref({ id: book.id, domain: book.domain }, book.bookId)
      ),
      lastModified: date(book.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.5,
    })
  }
  for (const clipping of rows.recent) {
    entries.push({
      url: absoluteUrl(
        clippingHref(
          { id: clipping.userId, domain: clipping.domain },
          clipping.id
        )
      ),
      lastModified: date(clipping.updatedAt),
      changeFrequency: 'monthly',
      priority: 0.4,
    })
  }
  return entries
}

/**
 * Shared by every crawler for an hour. A database failure is kept for a few
 * minutes and still lists the static pages, so the sitemap never errors.
 */
export async function cachedSitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache'
  cacheTag('sitemap')
  try {
    const rows = await sitemapRows()
    cacheLife('hours')
    return toSitemap(rows)
  } catch (error) {
    cacheLife('minutes')
    console.error('sitemap: public pages unavailable', error)
    return toSitemap(null)
  }
}
