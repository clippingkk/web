'use client'

import { useTranslation } from '@/i18n/client'
import type { WenquBook } from '@/services/wenqu'

import MiniCover from './mini-cover'

type HighlightBookButtonProps = {
  bookId: string
  /** Wenqu's record for the book, once it has loaded. */
  book?: WenquBook | null
  /** The Kindle title, until Wenqu's metadata arrives. */
  fallbackTitle: string
  /** Tapping the cover narrows the page to this book. */
  onPick: (bookId: string) => void
}

/** The book a highlight comes from, on the card's right. */
function HighlightBookButton({
  bookId,
  book,
  fallbackTitle,
  onPick,
}: HighlightBookButtonProps) {
  const { t } = useTranslation(undefined, 'library')
  const title = book?.title || fallbackTitle || t('highlights.card.untitled')
  const label = t('highlights.card.showBook', { title })
  return (
    <button
      type="button"
      onClick={() => onPick(bookId)}
      title={label}
      aria-label={label}
      className="rounded-lake-control focus-visible:ring-lake-ring flex w-16 cursor-pointer flex-col items-center gap-1.5 outline-none focus-visible:ring-2"
    >
      <MiniCover book={book} title={title} className="w-[52px]" />
      <span className="text-lake-fg-muted line-clamp-2 w-16 text-center text-[11px] leading-tight">
        {title}
      </span>
    </button>
  )
}

export default HighlightBookButton
