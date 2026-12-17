import type { MetadataRoute } from 'next'
import { connection } from 'next/server'

import { cachedSitemap } from '@/server/seo/sitemap'

/**
 * /sitemap.xml: the marketing pages and the public library (readers, their
 * books and their newest highlights), built at request time from the
 * database, never at build (docs/seo.md).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection()
  return cachedSitemap()
}
