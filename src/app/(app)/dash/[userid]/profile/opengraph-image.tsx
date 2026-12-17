import OGImageProfile from '@/components/og/image-profile'
import { contentLanguage, OG_IMAGE_SIZE } from '@/lib/seo'
import { wenquBook } from '@/server/data/wenqu'
import { remoteImage } from '@/server/og/assets'
import { ogReader, ogReaderStats } from '@/server/og/data'
import { renderOgImage, renderSiteCard } from '@/server/og/render'
import { resolveMediaUrl } from '@/utils/image'

export const alt = 'A reader on ClippingKK'
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

type ImageProps = {
  params: Promise<{ userid: string }>
}

/**
 * A reader's card. Their library and highlights pages re-export it as their
 * own opengraph-image: a route group gives each file a hashed URL, so pages
 * can't point at another segment's card by path.
 */
export default async function Image(props: ImageProps) {
  const { userid } = await props.params
  const reader = await ogReader(userid).catch(() => null)
  if (!reader) return renderSiteCard()

  const [stats, avatar] = await Promise.all([
    ogReaderStats(reader.id).catch(() => null),
    remoteImage(resolveMediaUrl(reader.avatar)),
  ])
  const latest = stats?.latest
  const book = latest ? await wenquBook(latest.bookId) : null
  const bookTitle = book?.title || latest?.title || ''
  return renderOgImage(
    <OGImageProfile
      reader={{ name: reader.name, avatar, bio: reader.bio }}
      highlights={stats?.highlights ?? 0}
      books={stats?.books ?? 0}
      since={reader.createdAt.getFullYear()}
      excerpt={latest ? { content: latest.content, book: bookTitle } : null}
      language={contentLanguage(reader.name, reader.bio, latest?.content)}
    />
  )
}
