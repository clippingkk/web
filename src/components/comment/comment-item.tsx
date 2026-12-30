'use client'

import ConfirmDialog from '@annatarhe/lake-ui/confirm-dialog'
import IconButton from '@annatarhe/lake-ui/icon-button'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

import { DeleteIcon, LibraryIcon } from '@/components/icons'
import Markdown from '@/components/markdown/markdown'
import UserChip from '@/components/user/user-chip'
import { DeleteBookCommentDocument, DeleteCommentDocument } from '@/gql/graphql'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'
import { graphqlRequest } from '@/services/graphql-client'
import { formatDate } from '@/utils/format-date'
import { bookHref, clippingHref, dashHref } from '@/utils/profile.utils'

import { splitClippingLines } from '../clipping/clipping-text'

/** The editor can't insert images, so a comment never shows one. */
const COMMENT_DISALLOWED = ['img']

export type CommentItemData = {
  id: number
  content: string
  createdAt: string
  creator: {
    id: number
    name: string
    avatar?: string | null
    domain?: string | null
  }
  belongsTo?: {
    id: number
    title: string
    content: string
    bookID?: string
  } | null
  /** Book comments only: the author's highlights in the book you may see. */
  creatorClippingsCount?: number
}

type CommentItemProps = {
  comment: CommentItemData
  viewerId?: number | null
  /**
   * `with-context` quotes the highlight the comment belongs to; `in-book`
   * does too, under a heading that already names the book and its reader.
   */
  variant?: 'thread' | 'with-context' | 'in-book'
  /** Set for a comment on a whole book (its Douban id). */
  doubanId?: string
  /** Administrators may remove anyone's book comment. */
  canModerate?: boolean
  onDeleted?: (id: number) => void
}

function CommentItem(props: CommentItemProps) {
  const {
    comment,
    viewerId,
    variant = 'thread',
    doubanId,
    canModerate,
    onDeleted,
  } = props
  const { t, i18n } = useTranslation(undefined, 'reading')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const canDelete =
    (!!viewerId && viewerId === comment.creator.id) ||
    (!!doubanId && !!canModerate)
  const highlights = doubanId ? (comment.creatorClippingsCount ?? 0) : 0
  const excerpt = comment.belongsTo
    ? (splitClippingLines(comment.belongsTo.content, 1)[0] ?? '')
    : ''
  const quotesHighlight = variant !== 'thread' && !!comment.belongsTo
  const date = (
    <time dateTime={comment.createdAt}>
      {formatDate(comment.createdAt, i18n.language)}
    </time>
  )

  const onDelete = async () => {
    try {
      const variables = { id: comment.id }
      if (doubanId)
        await graphqlRequest(DeleteBookCommentDocument, variables, {
          quiet: true,
        })
      else
        await graphqlRequest(DeleteCommentDocument, variables, { quiet: true })
      toast.success(t('comments.deleted'))
      onDeleted?.(comment.id)
    } catch (error) {
      toast.error(t('comments.deleteFailed'))
      throw error
    }
  }

  return (
    <article
      className={cn(
        'border-lake-line flex flex-col gap-3 border-b last:border-b-0',
        variant === 'in-book' ? 'py-5' : 'py-6'
      )}
    >
      <header
        className={cn(
          'flex justify-between gap-3',
          variant === 'in-book' ? 'items-center' : 'items-start'
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          {variant === 'in-book' ? (
            <p className="type-meta">{date}</p>
          ) : (
            <UserChip
              href={dashHref(comment.creator, 'profile')}
              name={comment.creator.name}
              avatar={comment.creator.avatar}
              detail={date}
            />
          )}
          {doubanId && highlights > 0 ? (
            <Link
              href={bookHref(comment.creator, doubanId)}
              aria-label={t('bookComments.readerBadgeLabel', {
                count: highlights,
                name: comment.creator.name,
              })}
              className="bg-marker text-lake-fg-muted hover:text-lake-fg focus-visible:ring-lake-ring inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              <LibraryIcon className="size-3.5" aria-hidden="true" />
              {t('bookComments.readerBadge', { count: highlights })}
            </Link>
          ) : null}
        </div>
        {canDelete ? (
          <IconButton
            variant="ghost"
            size="sm"
            label={t('comments.delete')}
            icon={<DeleteIcon className="size-4" />}
            onClick={() => setConfirmOpen(true)}
          />
        ) : null}
      </header>

      {quotesHighlight && comment.belongsTo ? (
        <Link
          href={clippingHref(comment.creator, comment.belongsTo.id)}
          className="group rounded-lake-control border-lake-line hover:bg-lake-surface-muted/60 focus-visible:ring-lake-ring block border-l-2 py-1 pl-4 transition-colors duration-150 outline-none focus-visible:ring-2"
        >
          {variant === 'with-context' ? (
            <p className="type-eyebrow truncate">{comment.belongsTo.title}</p>
          ) : null}
          <p
            className={cn(
              'type-quote text-lake-fg-muted line-clamp-3',
              variant === 'with-context' && 'mt-1'
            )}
          >
            {excerpt}
          </p>
        </Link>
      ) : null}

      <Markdown
        className="text-lake-fg text-[0.9375rem] leading-relaxed"
        text={comment.content}
        disallowedElements={COMMENT_DISALLOWED}
      />

      {canDelete ? (
        <ConfirmDialog
          isOpen={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={onDelete}
          tone="danger"
          title={t('comments.deleteTitle')}
          description={t('comments.deleteDescription')}
          confirmLabel={t('comments.confirmDelete')}
          cancelLabel={t('comments.cancel')}
        />
      ) : null}
    </article>
  )
}

export default CommentItem
