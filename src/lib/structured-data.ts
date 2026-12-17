import { absoluteUrl, SITE_NAME, SITE_URL } from './seo'

/**
 * schema.org JSON-LD for the public pages (docs/seo.md). Builders are pure and
 * leave out every field they have no value for. Render them with <JsonLd>.
 */

type Thing = Record<string, unknown>

/** Drops undefined, null, '' and empty arrays, so the output has no blanks. */
function compact<T extends Thing>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, v]) =>
        v !== undefined &&
        v !== null &&
        v !== '' &&
        !(Array.isArray(v) && v.length === 0)
    )
  ) as T
}

const LOGO = absoluteUrl('/icons/icon-512.png')

/** ClippingKK itself, the publisher of every page. */
export function organizationJsonLd(): Thing {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: SITE_URL,
    logo: LOGO,
    sameAs: ['https://github.com/clippingkk', 'https://x.com/AnnatarHe'],
  }
}

/** The site and its publisher, for the front doors (/ and /about). */
export function websiteJsonLd(description: string, language: string): Thing {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: SITE_NAME,
        url: SITE_URL,
        description,
        inLanguage: language,
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: SITE_URL,
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Web, iOS',
        description,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      organizationJsonLd(),
    ],
  }
}

export type BookFacts = {
  title: string
  author?: string | null
  isbn?: string | null
  cover?: string | null
  publisher?: string | null
  pubdate?: string | null
  pages?: number | null
  doubanUrl?: string | null
  description?: string | null
}

/** A Book node. Wenqu's `author` may name several people, split on / and ,. */
export function bookNode(book: BookFacts): Thing {
  const authors = (book.author ?? '')
    .split(/\s*[/,，、]\s*/)
    .map((name) => name.trim())
    .filter(Boolean)
  return compact({
    '@type': 'Book',
    name: book.title,
    author: authors.map((name) => ({ '@type': 'Person', name })),
    isbn: book.isbn,
    image: book.cover,
    publisher: book.publisher
      ? { '@type': 'Organization', name: book.publisher }
      : undefined,
    datePublished: book.pubdate,
    numberOfPages: book.pages || undefined,
    sameAs: book.doubanUrl,
    description: book.description,
  })
}

function readerNode(reader: {
  name: string
  url: string
  image?: string | null
}) {
  return compact({
    '@type': 'Person',
    name: reader.name,
    url: absoluteUrl(reader.url),
    image: reader.image,
  })
}

/** A reader's page about one book: the book, and whose shelf it is on. */
export function bookPageJsonLd(input: {
  url: string
  book: BookFacts
  reader: { name: string; url: string }
  highlights: number
}): Thing {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url: absoluteUrl(input.url),
    name: input.book.title,
    mainEntity: bookNode(input.book),
    author: readerNode(input.reader),
    publisher: { '@id': `${SITE_URL}/#organization` },
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/WriteAction',
      userInteractionCount: input.highlights,
    },
  }
}

/** A highlight: the passage, the book it is from, and who kept it. */
export function quotationJsonLd(input: {
  url: string
  text: string
  book: BookFacts | null
  reader: { name: string; url: string; image?: string | null }
  createdAt?: string | null
  language?: string
}): Thing {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Quotation',
    url: absoluteUrl(input.url),
    text: input.text,
    inLanguage: input.language,
    isPartOf: input.book ? bookNode(input.book) : undefined,
    // The book's author wrote the words; the reader chose them.
    creator: input.book ? bookNode(input.book).author : undefined,
    author: readerNode(input.reader),
    dateCreated: input.createdAt,
    publisher: { '@id': `${SITE_URL}/#organization` },
  })
}

/** A reader's profile (Google's ProfilePage). */
export function profilePageJsonLd(input: {
  url: string
  name: string
  slug: string
  image?: string | null
  bio?: string | null
  createdAt?: string | null
  highlights: number
}): Thing {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: absoluteUrl(input.url),
    dateCreated: input.createdAt,
    mainEntity: compact({
      '@type': 'Person',
      name: input.name,
      alternateName: input.slug,
      identifier: input.slug,
      image: input.image,
      description: input.bio,
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/WriteAction',
        userInteractionCount: input.highlights,
      },
    }),
  })
}

/**
 * JSON for a <script type="application/ld+json">. `<` is escaped so a
 * highlight containing `</script>` can't end the tag early.
 */
export function serializeJsonLd(data: Thing) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
