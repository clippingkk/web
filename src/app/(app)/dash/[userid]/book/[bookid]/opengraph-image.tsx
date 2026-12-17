import OGImageBook from '@/components/og/image-book'
import { contentLanguage, OG_IMAGE_SIZE } from '@/lib/seo'
import { wenquBook } from '@/server/data/wenqu'
import { remoteImage } from '@/server/og/assets'
import { ogReader, ogShelfBook } from '@/server/og/data'
import { renderOgImage, renderSiteCard } from '@/server/og/render'
import { resolveMediaUrl } from '@/utils/image'

export const alt = 'A book on a reader’s shelf on ClippingKK'
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

type ImageProps = {
  params: Promise<{ userid: string; bookid: string }>
}

/** The book on this reader's shelf; one with no public highlights gets the site's card. */
export default async function Image(props: ImageProps) {
  const { userid, bookid } = await props.params
  const reader = await ogReader(userid).catch(() => null)
  const shelf = reader
    ? await ogShelfBook(reader.id, bookid).catch(() => null)
    : null
  if (!reader || !shelf?.highlights) return renderSiteCard()

  const book = await wenquBook(bookid)
  const [cover, avatar] = await Promise.all([
    remoteImage(book?.image),
    remoteImage(resolveMediaUrl(reader.avatar)),
  ])
  const title = book?.title || shelf.kindleTitle || bookid
  return renderOgImage(
    <OGImageBook
      book={{ title, author: book?.author, cover }}
      reader={{ name: reader.name, avatar }}
      highlights={shelf.highlights}
      excerpt={shelf.excerpt}
      language={contentLanguage(title, shelf.excerpt)}
    />
  )
}
