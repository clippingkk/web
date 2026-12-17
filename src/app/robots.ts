import type { MetadataRoute } from 'next'

import { SITE_URL } from '@/lib/seo'

/**
 * /robots.txt. Readers' public pages are open to every crawler; APIs, sign-in,
 * checkout and the pages that only ever show the signed-in reader's own
 * account are not worth a crawl (they also say noindex).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/auth',
          '/chat/',
          '/payment/',
          '/dash/*/settings',
          '/dash/*/admin',
          '/dash/*/upload',
          '/dash/*/unchecked',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
