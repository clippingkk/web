'use client'

import EmptyState from '@annatarhe/lake-ui/empty-state'
import Link from 'next/link'
import type React from 'react'
import { useMemo } from 'react'

import BookCover from '@/components/book/book-cover'
import { CommentIcon } from '@/components/icons'
import LoadMoreFooter from '@/components/list/load-more-footer'
import { useMultipleBook } from '@/hooks/book'
import { useTranslation } from '@/i18n/client'
import type { WenquBook } from '@/services/wenqu'
import { bookHref, type SlugUser } from '@/utils/profile.utils'

import CommentItem, { type CommentItemData } from './comment-item'
import { type CommentBookGroup, groupCommentsByBook } from './group-by-book'
import { useCommentPages } from './use-comment-pages'

type CommentBookGroupsProps = {
  /** The reader whose comments these are; book links open their shelf. */
  user: SlugUser
  initialItems: CommentItemData[]
  initialCount: number
  pageSize: number
  viewerId?: number | null
  emptyTitle: string
  emptyDescription?: string
}

/**
 * A reader's comments, one section per book: the book's cover and title,
 * then every comment on a highlight from it, each quoting its highlight.
 */
function CommentBookGroups(props: CommentBookGroupsProps) {
  const {
    user,
    initialItems,
    initialCount,
    pageSize,
    viewerId,
    emptyTitle,
    emptyDescription,
  } = props
  const { items, count, loading, hasMore, loadMore, remove } = useCommentPages({
    uid: user.id,
    initialItems,
    initialCount,
    pageSize,
  })
  const groups = useMemo(() => groupCommentsByBook(items), [items])
  const doubanIds = useMemo(
    () => groups.flatMap((g) => (g.doubanId ? [g.doubanId] : [])),
    [groups]
  )
  const { books } = useMultipleBook(doubanIds)
  const bookById = useMemo(
    () => new Map(books.map((b) => [String(b.doubanId), b])),
    [books]
  )

  if (items.length === 0 && !hasMore) {
    return (
      <EmptyState
        icon={<CommentIcon className="size-6" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    )
  }

  return (
    <div className="flex flex-col gap-12">
      {groups.map((group, i) => (
        <BookGroup
          key={group.key}
          index={i}
          group={group}
          book={group.doubanId ? bookById.get(group.doubanId) : undefined}
          user={user}
          viewerId={viewerId}
          onDeleted={remove}
        />
      ))}
      <LoadMoreFooter
        hasMore={hasMore}
        loading={loading}
        onLoadMore={loadMore}
        showEnd={count > pageSize}
      />
    </div>
  )
}

type BookGroupProps = {
  index: number
  group: CommentBookGroup
  book?: WenquBook
  user: SlugUser
  viewerId?: number | null
  onDeleted: (id: number) => void
}

function BookGroup(props: BookGroupProps) {
  const { index, group, book, user, viewerId, onDeleted } = props
  const { t } = useTranslation(undefined, 'reading')
  const title = book?.title || group.title || t('commentsPage.untitledBook')
  const headingId = `comments-book-${index}`
  const href = group.doubanId ? bookHref(user, group.doubanId) : null

  return (
    <section
      aria-labelledby={headingId}
      className="motion-rise flex flex-col"
      style={{ '--i': Math.min(index, 6) } as React.CSSProperties}
    >
      <header className="border-lake-line flex items-center gap-4 border-b pb-4">
        <div className="@page-sm:w-12 w-11 shrink-0">
          <BookCover book={book} title={title} author={book?.author} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id={headingId}
            className="type-heading font-reading text-lake-fg line-clamp-2"
          >
            {href ? (
              <Link
                href={href}
                className="hover:text-lake-accent-text focus-visible:ring-lake-ring rounded-sm transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          <p className="type-meta flex min-w-0 flex-wrap items-center gap-x-2">
            {book?.author ? (
              <>
                <span className="truncate">{book.author}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : null}
            <span className="shrink-0">
              {t('comments.count', { count: group.comments.length })}
            </span>
          </p>
        </div>
      </header>
      <div className="@page-sm:pl-16">
        {group.comments.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            variant="in-book"
            viewerId={viewerId}
            onDeleted={onDeleted}
          />
        ))}
      </div>
    </section>
  )
}

export default CommentBookGroups
