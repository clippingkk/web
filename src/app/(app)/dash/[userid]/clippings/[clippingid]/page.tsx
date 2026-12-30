import Badge from '@annatarhe/lake-ui/badge'
import Button from '@annatarhe/lake-ui/button'
import Skeleton from '@annatarhe/lake-ui/skeleton'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'

import BookCover from '@/components/book/book-cover'
import ClippingActions from '@/components/clipping/clipping-actions'
import { splitClippingLines } from '@/components/clipping/clipping-text'
import PassageNotePanel from '@/components/clipping/passage-note-panel'
import {
  getSiblingLinks,
  parseChannel,
} from '@/components/clipping/sibling-links'
import { LockIcon } from '@/components/icons'
import Page from '@/components/layout/page'
import ReactionBar from '@/components/reaction/reaction-bar'
import JsonLd from '@/components/seo/json-ld'
import UserChip from '@/components/user/user-chip'
import { checkIsPremium } from '@/compute/user'
import { STORAGE_LANG_KEY } from '@/constants/storage'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { absoluteUrl, contentLanguage } from '@/lib/seo'
import { quotationJsonLd } from '@/lib/structured-data'
import { toHtmlLang } from '@/lib/theme'
import { cachedPassageNote } from '@/server/ai/passage-note'
import { getViewer } from '@/server/data/viewer'
import { isValidDoubanId } from '@/services/wenqu'
import { formatDate } from '@/utils/format-date'
import {
  bookHref,
  clippingHref,
  dashHref,
  getUserSlug,
} from '@/utils/profile.utils'
import { parseRouteId } from '@/utils/route-id'

import CommentsSection from './comments-section'
import { getClippingPage } from './data'

type PageProps = {
  params: Promise<{ clippingid: string; userid: string }>
  searchParams: Promise<{ iac?: string }>
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { clippingid } = await props.params
  const [{ clipping, book }, { t }] = await Promise.all([
    getClippingPage(parseRouteId(clippingid)),
    getTranslation(undefined, 'reading'),
  ])
  const name = clipping.creator.name
  return pageMetadata({
    title:
      book?.title || clipping.title
        ? t('meta.title', { book: book?.title || clipping.title, name })
        : t('meta.fallbackTitle', { name }),
    description: splitClippingLines(clipping.content).join(' '),
    path: clippingHref(clipping.creator, clipping.id),
    // The card is this segment's opengraph-image.
    image: 'file',
    type: 'article',
    // Only its owner sees a private highlight; it never belongs in an index.
    noindex: !clipping.visible,
    article: {
      publishedTime: clipping.createdAt,
      authors: [absoluteUrl(dashHref(clipping.creator, 'profile'))],
      section: book?.title ?? clipping.title,
    },
  })
}

function CommentsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <Skeleton shape="text" className="h-6 w-40" />
      <Skeleton className="rounded-lake-control h-28 w-full" />
    </div>
  )
}

async function ClippingPage(props: PageProps) {
  const [{ clippingid }, { iac }] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  const [{ clipping, book }, viewer, { t, i18n }] = await Promise.all([
    getClippingPage(parseRouteId(clippingid)),
    getViewer(),
    getTranslation(undefined, 'reading'),
  ])

  const creator = clipping.creator
  const isOwner = viewer?.id === creator.id
  const hasBook = isValidDoubanId(clipping.bookID)
  const bookTitle = book?.title ?? clipping.title
  const lines = splitClippingLines(clipping.content)
  const siblings = getSiblingLinks(
    parseChannel(iac),
    creator,
    clipping.prevClipping,
    clipping.nextClipping
  )
  const initialNote =
    viewer && clipping.content
      ? await cachedPassageNote(
          viewer.id,
          { id: clipping.id, content: clipping.content },
          (await cookies()).get(STORAGE_LANG_KEY)?.value
        )
      : null

  return (
    <Page width="wide">
      {clipping.visible ? (
        <JsonLd
          data={quotationJsonLd({
            url: clippingHref(creator, clipping.id),
            text: lines.join('\n'),
            book: book
              ? {
                  title: book.title,
                  author: book.author,
                  isbn: book.isbn,
                  cover: book.image,
                  doubanUrl: book.url,
                }
              : { title: bookTitle },
            reader: {
              name: creator.name,
              url: dashHref(creator, 'profile'),
            },
            createdAt: clipping.createdAt,
            language: toHtmlLang(contentLanguage(clipping.content)),
          })}
        />
      ) : null}
      <div className="@page-lg:grid-cols-[minmax(0,1fr)_18rem] @page-lg:gap-16 grid gap-12">
        <article className="flex max-w-3xl min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-1">
            <p className="type-eyebrow">{t('kicker')}</p>
            {hasBook ? (
              <Link
                href={bookHref(creator, clipping.bookID)}
                className="font-reading text-lake-fg hover:text-lake-accent-text focus-visible:ring-lake-ring w-fit rounded-sm text-xl font-semibold transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                {bookTitle}
              </Link>
            ) : (
              <p className="font-reading text-lake-fg text-xl font-semibold">
                {bookTitle}
              </p>
            )}
            {book?.author ? (
              <p className="text-lake-fg-muted text-sm">{book.author}</p>
            ) : null}
          </div>

          <blockquote className="relative">
            <span
              aria-hidden="true"
              className="font-reading text-lake-accent-text/40 @page-md:-left-10 absolute -top-8 -left-1 text-7xl leading-none select-none"
            >
              “
            </span>
            <div className="type-quote-lg text-lake-fg flex flex-col gap-5">
              {lines.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          </blockquote>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <UserChip
              href={dashHref(creator, 'profile')}
              name={creator.name}
              avatar={creator.avatar}
              isPremium={checkIsPremium(creator.premiumEndAt)}
              detail={
                <time dateTime={clipping.createdAt}>
                  {formatDate(clipping.createdAt, i18n.language, 'long')}
                </time>
              }
            />
            {clipping.pageAt ? (
              <span className="type-meta">{clipping.pageAt}</span>
            ) : null}
            {isOwner && !clipping.visible ? (
              <Badge
                tone="neutral"
                variant="outline"
                size="sm"
                icon={<LockIcon className="size-3" aria-hidden="true" />}
              >
                {t('private')}
              </Badge>
            ) : null}
          </div>

          <div className="border-lake-line flex flex-wrap items-center justify-between gap-4 border-y py-4">
            <ReactionBar
              clippingId={clipping.id}
              viewerId={viewer?.id}
              symbolCounts={clipping.reactionData.symbolCounts}
            />
            <ClippingActions
              clipping={clipping}
              book={book}
              creatorSlug={getUserSlug(creator)}
              isOwner={isOwner}
            />
          </div>

          {siblings.prev || siblings.next ? (
            <nav
              aria-label={t('siblings.label')}
              className="flex items-center justify-between gap-3"
            >
              {siblings.prev ? (
                <Button
                  variant="ghost"
                  size="sm"
                  leadingIcon={<ArrowLeft className="size-4" />}
                  render={<Link href={siblings.prev} />}
                >
                  {t('siblings.prev')}
                </Button>
              ) : (
                <span />
              )}
              {siblings.next ? (
                <Button
                  variant="ghost"
                  size="sm"
                  trailingIcon={<ArrowRight className="size-4" />}
                  render={<Link href={siblings.next} />}
                >
                  {t('siblings.next')}
                </Button>
              ) : null}
            </nav>
          ) : null}
        </article>

        <aside className="@page-lg:sticky @page-lg:top-20 @page-lg:self-start flex flex-col gap-6">
          {hasBook ? (
            <Link
              href={bookHref(creator, clipping.bookID)}
              className="group rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong focus-visible:ring-lake-ring @page-lg:flex-col flex gap-4 border p-4 transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              <BookCover
                book={book}
                title={bookTitle}
                className="@page-lg:w-32 w-20 shrink-0"
              />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-reading text-lake-fg group-hover:text-lake-accent-text font-semibold transition-colors duration-150">
                  {bookTitle}
                </span>
                {book?.author ? (
                  <span className="text-lake-fg-muted text-sm">
                    {book.author}
                  </span>
                ) : null}
                <span className="type-meta mt-1">
                  {t('book.highlightsBy', { name: creator.name })}
                </span>
              </span>
            </Link>
          ) : null}
          <PassageNotePanel
            clippingId={clipping.id}
            signedIn={!!viewer}
            initial={initialNote}
          />
        </aside>
      </div>

      <div className="w-full max-w-3xl">
        <Suspense fallback={<CommentsSkeleton />}>
          <CommentsSection
            clippingId={clipping.id}
            bookTitle={bookTitle}
            viewer={viewer}
          />
        </Suspense>
      </div>
    </Page>
  )
}

export default ClippingPage
