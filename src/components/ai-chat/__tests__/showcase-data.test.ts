import { describe, expect, it } from 'vitest'

import type { PublicData } from '@/components/marketing/landing-data'
import type { WenquBook } from '@/services/wenqu'

import { dealShowcase, showcaseItems } from '../showcase-data'

function data(): PublicData {
  const creator = (id: number) => ({
    id,
    name: `Reader ${id}`,
    avatar: 'null',
    domain: '',
  })
  return {
    users: [1, 2, 3, 4, 5].map((id) => ({
      id,
      name: `Reader ${id}`,
      avatar: id === 1 ? 'https://img.test/1.png' : 'null',
      domain: '',
      premiumEndAt: '',
    })),
    books: [
      { doubanId: '1000001', clippingsCount: 40 },
      { doubanId: '1000002', clippingsCount: 12 },
    ],
    clippings: [1, 2, 3, 4, 5].map((id) => ({
      id: id * 10,
      content:
        `A sentence long enough to be worth reading, number ${id}. `.repeat(
          id === 5 ? 10 : 1
        ),
      bookID: id % 2 ? '1000001' : '1000002',
      title: `Kindle title ${id}`,
      createdAt: '2026-12-01T00:00:00Z',
      creator: creator(id),
    })),
  } as PublicData
}

const books = new Map<string, WenquBook>([
  [
    '1000001',
    {
      title: 'Walden',
      author: 'Thoreau',
      image: 'https://img.test/walden.jpg',
    } as WenquBook,
  ],
])

/** Keeps the input order, so the test can read the result. */
const noShuffle = () => 0.999

describe('showcase', () => {
  it('turns the public feed into clipping, book and reader cards', () => {
    const kinds = showcaseItems(data(), books, noShuffle)
    expect(kinds.clippings.length).toBeGreaterThan(0)
    const walden = kinds.books.find((b) => b.key === 'book-1000001')
    expect(walden).toMatchObject({
      kind: 'book',
      title: 'Walden',
      author: 'Thoreau',
      cover: 'https://img.test/walden.jpg',
      highlights: 40,
    })
    // Without Wenqu, the Kindle title stands in.
    expect(kinds.books.find((b) => b.key === 'book-1000002')).toMatchObject({
      title: expect.stringContaining('Kindle title'),
      cover: null,
    })
    const first = kinds.readers.find((r) => r.key === 'reader-1')
    expect(first).toMatchObject({ avatar: 'https://img.test/1.png' })
    expect(kinds.readers.find((r) => r.key === 'reader-2')).toMatchObject({
      avatar: null,
    })
  })

  it('shortens long quotes', () => {
    const kinds = showcaseItems(data(), books, noShuffle)
    for (const card of kinds.clippings) {
      if (card.kind !== 'clipping') continue
      expect(card.content.length).toBeLessThanOrEqual(160)
    }
  })

  it('deals a mix of kinds into every column', () => {
    const stacks = dealShowcase(showcaseItems(data(), books, noShuffle), 4)
    expect(stacks).toHaveLength(4)
    for (const stack of stacks) {
      expect(stack.length).toBeGreaterThanOrEqual(2)
      expect(new Set(stack.map((item) => item.kind)).size).toBeGreaterThan(1)
    }
    expect(stacks.map((stack) => stack[0].kind)).not.toEqual([
      'clipping',
      'clipping',
      'clipping',
      'clipping',
    ])
  })

  it('deals nothing when the feed is too thin to fill the columns', () => {
    const thin = { ...data(), users: [], clippings: [], books: [] }
    expect(dealShowcase(showcaseItems(thin, books), 4)).toEqual([])
  })
})
