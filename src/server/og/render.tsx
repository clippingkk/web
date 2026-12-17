import 'server-only'
import { ImageResponse } from 'next/og'
import type React from 'react'

import OGImageSite from '@/components/og/image-site'
import { OG_IMAGE_SIZE } from '@/lib/seo'

import { ogFonts } from './assets'

/**
 * Cards change when a reader edits a highlight or makes it private, so they
 * are not immutable (next/og's default): CDNs and crawlers keep one for a day
 * and may serve it for a week more while fetching the new one.
 */
const CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'

/** Draws a 1200×630 card in LXGW WenKai. */
export async function renderOgImage(element: React.ReactElement) {
  return new ImageResponse(element, {
    ...OG_IMAGE_SIZE,
    fonts: await ogFonts(),
    headers: { 'cache-control': CACHE_CONTROL },
  })
}

/** The site's own card, for anything private, deleted or missing. */
export function renderSiteCard() {
  return renderOgImage(<OGImageSite />)
}
