import type { Metadata } from 'next'
import { cookies } from 'next/headers'

import { STORAGE_LANG_KEY } from '@/constants/storage'

import {
  absoluteUrl,
  DEFAULT_OG_IMAGE,
  metaDescription,
  OG_IMAGE_SIZE,
  ogLocales,
  SITE_NAME,
  SITE_URL,
  TWITTER_HANDLE,
} from './seo'

type OgImageInput = {
  url: string
  width?: number
  height?: number
  alt?: string
}

export type PageMetadataInput = {
  title: string
  description?: string | null
  /** Path of the canonical URL, e.g. `/dash/annatar/home`. */
  path?: string
  /**
   * The social card. Omitted: the site's own card. `'file'`: the segment has
   * an `opengraph-image` file, which Next only uses when the page's
   * `openGraph` has no `images` key at all. A string is a 1200×630 card.
   */
  image?: 'file' | string | OgImageInput | null
  type?: 'website' | 'article' | 'profile' | 'book'
  /** Keeps the page out of search results (it still passes on its links). */
  noindex?: boolean
  /** `og:article:*`: when it was written and by whom. */
  article?: {
    publishedTime?: string | null
    modifiedTime?: string | null
    authors?: string[]
    section?: string | null
  }
  /** `og:book:*`. */
  book?: {
    isbn?: string | null
    authors?: string[]
    releaseDate?: string | null
    tags?: string[]
  }
  /** `og:profile:username`. */
  profile?: { username?: string | null }
  /** Path of an Atom feed of the page's content. */
  feed?: { path: string; title: string }
}

function ogImage(image: PageMetadataInput['image']) {
  if (image === 'file') return undefined
  if (!image) return [DEFAULT_OG_IMAGE]
  if (typeof image === 'string')
    return [{ url: absoluteUrl(image), ...OG_IMAGE_SIZE }]
  return [{ ...image, url: absoluteUrl(image.url) }]
}

function titleOf(title: string) {
  if (!title) return SITE_NAME
  // Some titles already carry the name ("ClippingKK — ask your highlights").
  return title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`
}

/**
 * Title, description, canonical URL, Open Graph and Twitter cards for a page,
 * in the reader's language. Pure: `pageMetadata` adds the language.
 */
export function buildPageMetadata(
  input: PageMetadataInput,
  language?: string | null
): Metadata {
  const { path, type = 'website', noindex } = input
  const title = titleOf(input.title)
  const description = input.description
    ? metaDescription(input.description)
    : undefined
  const url = path ? absoluteUrl(path) : undefined
  const images = ogImage(input.image)

  const base = {
    url,
    title,
    description,
    siteName: SITE_NAME,
    ...ogLocales(language),
    // Next reads a segment's opengraph-image file only when `images` is absent.
    ...(images ? { images } : {}),
  }
  const openGraph: Metadata['openGraph'] =
    type === 'article'
      ? {
          ...base,
          type,
          publishedTime: input.article?.publishedTime ?? undefined,
          modifiedTime: input.article?.modifiedTime ?? undefined,
          authors: input.article?.authors,
          section: input.article?.section ?? undefined,
        }
      : type === 'book'
        ? {
            ...base,
            type,
            isbn: input.book?.isbn || undefined,
            authors: input.book?.authors,
            releaseDate: input.book?.releaseDate || undefined,
            tags: input.book?.tags,
          }
        : type === 'profile'
          ? {
              ...base,
              type,
              username: input.profile?.username ?? undefined,
            }
          : { ...base, type }

  return {
    metadataBase: new URL(SITE_URL),
    // Absolute: the root layout's template would add the name a second time.
    title: { absolute: title },
    description,
    alternates: {
      ...(url ? { canonical: url } : {}),
      ...(input.feed
        ? {
            types: {
              'application/atom+xml': [
                { url: absoluteUrl(input.feed.path), title: input.feed.title },
              ],
            },
          }
        : {}),
    },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph,
    // Title, description and image come from openGraph (Next fills them in),
    // so a segment's opengraph-image file reaches Twitter too.
    twitter: {
      card: 'summary_large_image',
      site: TWITTER_HANDLE,
      creator: TWITTER_HANDLE,
    },
  }
}

/** buildPageMetadata in the language the page renders in. */
export async function pageMetadata(input: PageMetadataInput) {
  const language = (await cookies()).get(STORAGE_LANG_KEY)?.value
  return buildPageMetadata(input, language)
}
