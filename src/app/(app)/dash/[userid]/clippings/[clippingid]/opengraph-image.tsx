import OGImageClipping from '@/components/og/image-clipping'
import { contentLanguage, OG_IMAGE_SIZE } from '@/lib/seo'
import { wenquBook } from '@/server/data/wenqu'
import { remoteImage } from '@/server/og/assets'
import { ogClipping } from '@/server/og/data'
import { renderOgImage, renderSiteCard } from '@/server/og/render'
import { resolveMediaUrl } from '@/utils/image'
import { parseRouteId } from '@/utils/route-id'

export const alt = 'A highlight shared on ClippingKK'
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

type ImageProps = {
  params: Promise<{ userid: string; clippingid: string }>
}

/** The highlight as a card; a private or missing one gets the site's card. */
export default async function Image(props: ImageProps) {
  const { clippingid } = await props.params
  const id = parseRouteId(clippingid)
  const clipping = id ? await ogClipping(id).catch(() => null) : null
  if (!clipping) return renderSiteCard()

  const book = await wenquBook(clipping.bookId)
  const [cover, avatar] = await Promise.all([
    remoteImage(book?.image),
    remoteImage(resolveMediaUrl(clipping.reader.avatar)),
  ])
  const title = book?.title || clipping.title
  return renderOgImage(
    <OGImageClipping
      content={clipping.content}
      book={{ title, author: book?.author, cover }}
      reader={{ name: clipping.reader.name, avatar }}
      language={contentLanguage(clipping.content, title)}
    />
  )
}
