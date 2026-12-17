import { describe, expect, it } from 'vitest'

import type { CommentItemData } from '../comment-item'
import { groupCommentsByBook } from '../group-by-book'

function comment(id: number, title: string, bookID = ''): CommentItemData {
  return {
    id,
    content: `comment ${id}`,
    createdAt: '2026-12-01T00:00:00Z',
    creator: { id: 1, name: 'Reader' },
    belongsTo: { id: id * 10, title, content: 'quote', bookID },
  }
}

describe('groupCommentsByBook', () => {
  it('keeps the newest-first order of books and of comments in each', () => {
    const groups = groupCommentsByBook([
      comment(9, 'Dune', '1234567'),
      comment(8, 'Walden', '7654321'),
      comment(7, 'Dune', '1234567'),
    ])
    expect(groups.map((g) => g.doubanId)).toEqual(['1234567', '7654321'])
    expect(groups[0].comments.map((c) => c.id)).toEqual([9, 7])
  })

  it('groups highlights with no Douban book by their title', () => {
    const groups = groupCommentsByBook([
      comment(3, 'Notes ', ''),
      comment(2, 'Notes', '0'),
      comment(1, 'Other', ''),
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({ key: 'title:Notes', doubanId: undefined })
    expect(groups[0].comments).toHaveLength(2)
  })

  it('puts the same Douban book together whatever its imported title', () => {
    const groups = groupCommentsByBook([
      comment(2, 'Dune (Kindle Edition)', '1234567'),
      comment(1, 'Dune', '1234567'),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].title).toBe('Dune (Kindle Edition)')
  })

  it('skips a comment whose highlight is gone', () => {
    expect(
      groupCommentsByBook([{ ...comment(1, 'Dune'), belongsTo: null }])
    ).toEqual([])
  })
})
