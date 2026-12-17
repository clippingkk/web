'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo } from 'react'

import { LibraryBooksDocument } from '@/gql/graphql'
import { useMultipleBook } from '@/hooks/book'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'
import { graphqlRequest } from '@/services/graphql-client'
import { bookHref, dashHref } from '@/utils/profile.utils'

/** The books the menu lists, most recently read first. */
const MENU_BOOKS = 8

/** Varied title-skeleton widths, so loading rows don't read as one block. */
const TITLE_WIDTHS = [72, 56, 84, 64]

type MenuBooksProps = {
  uid: number
  slug: string
}

/** The reader's latest books under Library, each opening in the panel. */
function MenuBooks({ uid, slug }: MenuBooksProps) {
  const { t } = useTranslation(undefined, 'chat')
  const pathname = usePathname()
  const variables = { uid, pagination: { limit: MENU_BOOKS, offset: 0 } }
  const { data, isPending, error } = useQuery({
    queryKey: ['graphql', 'LibraryBooks', variables],
    queryFn: ({ signal }) =>
      graphqlRequest(LibraryBooksDocument, variables, { signal, quiet: true }),
  })
  const ids = useMemo(
    () => (data?.books ?? []).map((book) => book.doubanId),
    [data]
  )
  const { books, loading: booksLoading } = useMultipleBook(ids)
  const byId = useMemo(
    () => new Map(books.map((book) => [String(book.doubanId), book])),
    [books]
  )

  if (isPending) {
    return (
      <ul className="flex flex-col gap-2 py-1 pl-9" aria-hidden="true">
        {[70, 55, 80].map((width) => (
          <li
            key={width}
            className="bg-lake-surface-muted motion-shimmer h-3.5 rounded"
            style={{ width: `${width}%` }}
          />
        ))}
      </ul>
    )
  }

  if (error || ids.length === 0) {
    return (
      <p className="text-lake-fg-subtle py-1 pl-9 text-xs">
        {error ? t('workspace.booksFailed') : t('workspace.booksEmpty')}
      </p>
    )
  }

  return (
    <ul className="flex flex-col">
      {data?.books.map((shelf, index) => {
        const book = byId.get(shelf.doubanId)
        const href = bookHref(slug, shelf.doubanId)
        // Wenqu still answering: hold the row's shape instead of calling the
        // book untitled. "Untitled" is only for a book Wenqu has no title for.
        const loading = !book && booksLoading
        const title = book?.title || t('workspace.bookUntitled')
        const active = pathname === href
        return (
          <li key={shelf.doubanId}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              aria-busy={loading || undefined}
              className={cn(
                'rounded-lake-control focus-visible:ring-lake-ring flex items-center gap-2.5 py-1.5 pr-2 pl-3.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2',
                active
                  ? 'bg-lake-surface-muted text-lake-fg'
                  : 'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg'
              )}
            >
              <span
                className={cn(
                  'bg-lake-surface-muted border-lake-line aspect-[2/3] w-3.5 shrink-0 overflow-hidden rounded-[2px] border',
                  loading && 'motion-shimmer'
                )}
              >
                {book?.image ? (
                  <img
                    src={book.image}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : null}
              </span>
              {loading ? (
                <span className="min-w-0 flex-1">
                  <span className="sr-only">{t('workspace.bookLoading')}</span>
                  <span
                    aria-hidden="true"
                    data-testid="menu-book-title-skeleton"
                    className="bg-lake-surface-muted motion-shimmer block h-3.5 rounded"
                    style={{
                      width: `${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}%`,
                    }}
                  />
                </span>
              ) : (
                <span className="font-reading min-w-0 flex-1 truncate">
                  {title}
                </span>
              )}
              <span className="text-lake-fg-subtle text-xs tabular-nums">
                {shelf.clippingsCount}
              </span>
            </Link>
          </li>
        )
      })}
      <li>
        <Link
          href={dashHref(slug, 'home')}
          className="text-lake-fg-subtle hover:text-lake-fg focus-visible:ring-lake-ring rounded-lake-control block py-1.5 pl-9 text-xs outline-none hover:underline focus-visible:ring-2"
        >
          {t('workspace.allBooks')}
        </Link>
      </li>
    </ul>
  )
}

export default MenuBooks
