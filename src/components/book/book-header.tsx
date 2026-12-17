import { buttonStyles } from '@annatarhe/lake-ui/button'
import { ExternalLink, Star } from 'lucide-react'
import type React from 'react'

import UserChip from '@/components/user/user-chip'
import { getTranslation } from '@/i18n'
import { blurhashColor } from '@/lib/blurhash-color'
import { cn } from '@/lib/utils'
import type { WenquBook } from '@/services/wenqu'
import { dashHref } from '@/utils/profile.utils'

import AskInChatButton from './ask-in-chat-button'
import BookCover from './book-cover'
import { publishedYear } from './book-meta'
import BookShareButton from './book-share-button'

type BookHeaderProps = {
  book: WenquBook | null
  /** The raw Kindle title, used when Wenqu has no record. */
  fallbackTitle: string
  doubanId: string
  owner: {
    id: number
    name: string
    avatar?: string | null
    domain?: string | null
  }
  isOwner: boolean
  clippingsCount: number
  /** Signed in: the chat beside the page can take the book. */
  canAsk: boolean
}

const TAGS_SHOWN = 6

/** Five stars for Douban's ten-point rating, halves rounded up. */
function Stars({ rating, label }: { rating: number; label: string }) {
  const filled = Math.round(rating / 2)
  return (
    <span className="inline-flex gap-0.5">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={cn(
            'size-3.5 stroke-[1.5]',
            i < filled
              ? 'fill-marker-solid text-marker-solid'
              : 'text-marker-solid fill-transparent'
          )}
        />
      ))}
    </span>
  )
}

/**
 * The top of a book page, tinted with the cover's own colour: the cover, the
 * title as Douban knows it, its rating and tags, and what to do with it.
 */
async function BookHeader(props: BookHeaderProps) {
  const {
    book,
    fallbackTitle,
    doubanId,
    owner,
    isOwner,
    clippingsCount,
    canAsk,
  } = props
  const { t } = await getTranslation(undefined, 'library')
  const title = book?.title || fallbackTitle
  const byline = [book?.author, book?.press, publishedYear(book?.pubdate)]
    .map((v) => v?.trim())
    .filter(Boolean)
  const tint = blurhashColor(book?.edges?.imageInfo?.blurHashValue)
  const rating = book?.rating ? Number(book.rating) : 0
  const tags = (book?.tags ?? []).filter(Boolean).slice(0, TAGS_SHOWN)

  return (
    <header
      className="rounded-lake-panel border-lake-line bg-lake-surface @page-md:p-8 relative overflow-hidden border p-5"
      style={
        tint
          ? {
              backgroundColor: `color-mix(in srgb, ${tint} 24%, var(--lake-surface))`,
            }
          : undefined
      }
    >
      <div className="@page-sm:flex-row @page-sm:items-end @page-md:gap-8 flex flex-col gap-5">
        <BookCover
          book={book}
          title={title}
          author={book?.author}
          className="motion-pop @page-md:w-36 w-28 shrink-0"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {isOwner ? null : (
            <div
              className="motion-rise mb-1"
              style={{ '--i': 0 } as React.CSSProperties}
            >
              <UserChip
                href={dashHref(owner, 'home')}
                name={owner.name}
                avatar={owner.avatar}
                detail={t('book.fromLibrary', { name: owner.name })}
              />
            </div>
          )}
          <h1
            className="type-display text-lake-fg motion-rise text-balance"
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {title}
          </h1>
          {book?.originTitle && book.originTitle !== title ? (
            <p
              className="font-reading text-lake-fg-muted motion-rise italic"
              style={{ '--i': 2 } as React.CSSProperties}
            >
              {book.originTitle}
            </p>
          ) : null}
          {byline.length ? (
            <p
              className="text-lake-fg motion-rise"
              style={{ '--i': 3 } as React.CSSProperties}
            >
              {byline.join(' · ')}
            </p>
          ) : null}
          {rating > 0 ? (
            <p
              className="motion-rise mt-1 flex items-center gap-2 text-sm"
              style={{ '--i': 4 } as React.CSSProperties}
            >
              <Stars
                rating={rating}
                label={t('book.rating', { rating: rating.toFixed(1) })}
              />
              <span
                aria-hidden="true"
                className="text-lake-fg font-semibold tabular-nums"
              >
                {rating.toFixed(1)}
              </span>
              <span aria-hidden="true" className="text-lake-fg-muted text-xs">
                {t('book.douban')}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {tags.length ? (
        <ul
          className="motion-rise mt-5 flex flex-wrap gap-1.5"
          style={{ '--i': 5 } as React.CSSProperties}
        >
          {tags.map((tag) => (
            <li
              key={tag}
              className="border-lake-line-strong text-lake-fg inline-flex h-6 items-center rounded-full border bg-black/10 px-2.5 text-xs"
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}

      <div
        className="motion-rise mt-5 flex flex-wrap items-center gap-2"
        style={{ '--i': 6 } as React.CSSProperties}
      >
        {canAsk ? (
          <AskInChatButton
            doubanId={doubanId}
            title={title}
            label={t('book.askInChat')}
          />
        ) : null}
        {book ? (
          <BookShareButton
            book={book}
            uid={owner.id}
            clippingsCount={clippingsCount}
            label={t('book.share')}
            variant={canAsk ? 'secondary' : 'primary'}
          />
        ) : null}
        {book?.url ? (
          <a
            href={book.url}
            target="_blank"
            rel="noreferrer"
            className={buttonStyles({ variant: 'ghost', size: 'sm' })}
          >
            {t('book.douban')}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </header>
  )
}

export default BookHeader
