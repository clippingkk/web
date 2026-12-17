import { OG_IMAGE_SIZE } from '@/lib/seo'
import { renderSiteCard } from '@/server/og/render'

export const alt = 'ClippingKK — the passages that stayed with you'
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

/** The site's own card; pages without one of their own use it too. */
export default function Image() {
  return renderSiteCard()
}
