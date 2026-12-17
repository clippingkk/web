import BookCover from '@/components/book/book-cover'
import { cn } from '@/lib/utils'
import type { WenquBook } from '@/services/wenqu'

type MiniCoverProps = {
  book?: WenquBook | null
  title: string
  className?: string
}

/**
 * A cover small enough to sit beside a quote. Without Wenqu's picture it is a
 * plain spine with the title set small, where BookCover's typographic cover
 * would clip its larger type.
 */
function MiniCover({ book, title, className }: MiniCoverProps) {
  if (book?.image)
    return <BookCover book={book} title={title} className={className} />
  return (
    <div
      aria-hidden="true"
      className={cn(
        'border-lake-line bg-lake-surface-muted relative aspect-[2/3] overflow-hidden rounded-[2px_5px_5px_2px] border py-1.5 pr-1 pl-2 shadow-[0_8px_16px_-8px_rgb(0_0_0/0.45)]',
        className
      )}
    >
      <span className="bg-lake-line-strong absolute inset-y-0 left-[3px] w-px" />
      <span className="font-reading text-lake-fg line-clamp-5 text-[9px] leading-tight font-semibold break-words">
        {book?.title || title}
      </span>
    </div>
  )
}

export default MiniCover
