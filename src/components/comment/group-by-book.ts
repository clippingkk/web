import { isValidDoubanId } from '@/services/wenqu'

import type { CommentItemData } from './comment-item'

export type CommentBookGroup = {
  /** The book's Douban id, or `title:<title>` for a highlight without one. */
  key: string
  /** Set when the highlight is matched to a Douban book. */
  doubanId?: string
  /** The title the highlight was imported with. */
  title: string
  comments: CommentItemData[]
}

/**
 * Groups a reader's comments by the book of the highlight each belongs to.
 * The list arrives newest first, so groups keep that order (the book with the
 * latest comment leads) and loading older comments only grows a group or adds
 * one at the end: nothing already on screen moves.
 */
export function groupCommentsByBook(
  comments: readonly CommentItemData[]
): CommentBookGroup[] {
  const groups = new Map<string, CommentBookGroup>()
  for (const comment of comments) {
    const clipping = comment.belongsTo
    if (!clipping) continue
    const bookID = clipping.bookID ?? ''
    const doubanId = isValidDoubanId(bookID) ? bookID : undefined
    const title = clipping.title.trim()
    const key = doubanId ?? `title:${title}`
    const group = groups.get(key)
    if (group) {
      group.comments.push(comment)
      continue
    }
    groups.set(key, { key, doubanId, title, comments: [comment] })
  }
  return [...groups.values()]
}
