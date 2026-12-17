import type { Metadata } from 'next'

import BookHeader from '@/components/book/book-header'
import BookMetrics from '@/components/book/book-metrics'
import Page from '@/components/layout/page'
import JsonLd from '@/components/seo/json-ld'
import { BookCommentsDocument, BookShelfDocument } from '@/gql/graphql'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { bookPageJsonLd } from '@/lib/structured-data'
import { cachedBookSummary } from '@/server/ai/book-summary'
import { bookInsights } from '@/server/books/insights'
import { clippingExtras } from '@/server/clippings/extras'
import { resolvePathUser } from '@/server/data/path-user'
import { serverQuery } from '@/server/data/query'
import { getViewer } from '@/server/data/viewer'
import { wenquBook } from '@/server/data/wenqu'
import { ogShelfBook } from '@/server/og/data'
import { bookHref, dashHref, getUserSlug } from '@/utils/profile.utils'

import BookAbout from './book-about'
import BookAiSummary from './book-ai-summary'
import BookClippings from './book-clippings'
import BookTabs from './book-tabs'

const PAGE_SIZE = 24
const COMMENTS_PAGE_SIZE = 20

type PageProps = {
  params: Promise<{ bookid: string; userid: string }>
}

function parseBookId(bookid: string) {
  return /^\d+$/.test(bookid) ? Number(bookid) : Number.NaN
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { bookid, userid } = await props.params
  const [user, book, { t }] = await Promise.all([
    resolvePathUser(userid),
    wenquBook(bookid),
    getTranslation(undefined, 'library'),
  ])
  // What a crawler may see: the public highlights, and Kindle's title when
  // Wenqu has none.
  const shelf = await ogShelfBook(user.id, bookid).catch(() => null)
  const title = book?.title || shelf?.kindleTitle || ''
  return pageMetadata({
    title: title
      ? t('book.meta.title', { title, name: user.name })
      : t('home.meta.title', { name: user.name }),
    description:
      book?.summary ||
      (title && shelf?.highlights
        ? t('book.meta.shelf', { title, name: user.name })
        : undefined),
    path: bookHref(user, bookid),
    // The card (cover, title, a passage) is this segment's opengraph-image.
    image: 'file',
    type: 'book',
    book: {
      isbn: book?.isbn,
      authors: book?.author ? [book.author] : undefined,
      releaseDate: book?.pubdate,
      tags: book?.tags?.slice(0, 6),
    },
  })
}

async function BookPage(props: PageProps) {
  const { bookid, userid } = await props.params
  const bookId = parseBookId(bookid)
  const [pathUser, viewer] = await Promise.all([
    resolvePathUser(userid),
    getViewer(),
  ])
  const viewerId = viewer?.id ?? 0
  const [data, book, comments, insights] = await Promise.all([
    // An unknown or non-numeric id has no visible clippings: not found.
    serverQuery(BookShelfDocument, {
      id: Number.isNaN(bookId) ? -1 : bookId,
      uid: pathUser.id,
      pagination: { limit: PAGE_SIZE, offset: 0 },
    }),
    wenquBook(bookid),
    // One discussion per book, whoever's shelf this is.
    serverQuery(BookCommentsDocument, {
      doubanId: bookid,
      pagination: { limit: COMMENTS_PAGE_SIZE },
    }),
    bookInsights({ doubanId: bookid, ownerId: pathUser.id, viewerId }),
  ])
  const isOwner = viewerId === pathUser.id
  const shelf = data.book
  const fallbackTitle = shelf.clippings[0]?.title ?? bookid
  const bookTitle = book?.title ?? fallbackTitle
  const canSummarize = isOwner && !!viewer && Number.isInteger(bookId)
  const [extras, initialSummary] = await Promise.all([
    clippingExtras(
      shelf.clippings.map((c) => c.id),
      viewerId
    ),
    canSummarize ? cachedBookSummary(viewerId, String(bookId)) : null,
  ])

  return (
    <Page width="wide" className="gap-6">
      <JsonLd
        data={bookPageJsonLd({
          url: bookHref(pathUser, bookid),
          book: {
            title: bookTitle,
            author: book?.author,
            isbn: book?.isbn,
            cover: book?.image,
            publisher: book?.press,
            pubdate: book?.pubdate,
            pages: book?.totalPages,
            doubanUrl: book?.url,
            description: book?.summary,
          },
          reader: { name: pathUser.name, url: dashHref(pathUser, 'profile') },
          highlights: shelf.clippingsCount,
        })}
      />
      <BookHeader
        book={book}
        fallbackTitle={fallbackTitle}
        doubanId={bookid}
        owner={pathUser}
        isOwner={isOwner}
        clippingsCount={shelf.clippingsCount}
        canAsk={!!viewer}
      />
      <BookMetrics
        insights={insights}
        clippingsCount={shelf.clippingsCount}
        isOwner={isOwner}
        ownerName={pathUser.name}
      />
      <BookTabs
        doubanId={bookid}
        bookTitle={bookTitle}
        highlightsCount={shelf.clippingsCount}
        highlights={
          <BookClippings
            bookId={bookId}
            uid={pathUser.id}
            slug={getUserSlug(pathUser)}
            bookTitle={bookTitle}
            doubanId={bookid}
            totalCount={shelf.clippingsCount}
            initialClippings={shelf.clippings}
            initialExtras={extras}
            pageSize={PAGE_SIZE}
            isOwner={isOwner}
            canAsk={!!viewer}
          />
        }
        about={<BookAbout book={book} />}
        aiSummary={
          canSummarize ? (
            <BookAiSummary
              bookId={String(bookId)}
              title={bookTitle}
              owner={pathUser}
              initial={initialSummary}
            />
          ) : undefined
        }
        initialComments={comments.bookComments.items}
        commentsCount={comments.bookComments.count}
        commentsPageSize={COMMENTS_PAGE_SIZE}
        viewer={
          viewer
            ? {
                id: viewer.id,
                name: viewer.name,
                avatar: viewer.avatar,
                isPremium: viewer.isPremium,
                isAdmin: viewer.isAdmin,
              }
            : null
        }
      />
    </Page>
  )
}

export default BookPage
