import {
  pickFeaturedClippings,
  pickReaders,
  pickShelfBooks,
  type PublicData,
} from '@/components/marketing/landing-data'
import { isValidDoubanId, type WenquBook } from '@/services/wenqu'
import { bookHref, clippingHref, dashHref } from '@/utils/profile.utils'

/** One card in the home page's showcase. Plain data: it crosses to the client. */
export type ShowcaseItem =
  | {
      kind: 'clipping'
      key: string
      content: string
      bookTitle: string
      readerName: string
      href: string
    }
  | {
      kind: 'book'
      key: string
      title: string
      author: string | null
      cover: string | null
      highlights: number | null
      href: string
    }
  | {
      kind: 'reader'
      key: string
      name: string
      avatar: string | null
      href: string
    }

const PER_KIND = 8
const QUOTE_LENGTH = 160

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function clip(text: string) {
  const trimmed = text.trim().replace(/\s+/g, ' ')
  return trimmed.length > QUOTE_LENGTH
    ? `${trimmed.slice(0, QUOTE_LENGTH - 1)}…`
    : trimmed
}

function avatarOf(avatar: string | null | undefined) {
  return avatar && avatar !== 'null' ? avatar : null
}

/** The public feed as clippings, books and readers, each kind shuffled. */
export function showcaseItems(
  data: PublicData,
  books: ReadonlyMap<string, WenquBook>,
  random: () => number = Math.random
) {
  const clippings = pickFeaturedClippings(data.clippings, PER_KIND).map(
    (c): ShowcaseItem => ({
      kind: 'clipping',
      key: `clipping-${c.id}`,
      content: clip(c.content),
      bookTitle: books.get(c.bookID)?.title || c.title || '',
      readerName: c.creator.name,
      href: clippingHref(c.creator, c.id),
    })
  )
  const shelf = pickShelfBooks(data, PER_KIND)
    .filter((b) => isValidDoubanId(b.doubanId))
    .flatMap((b): ShowcaseItem[] => {
      const book = books.get(b.doubanId)
      const title = book?.title || b.title
      if (!title) return []
      return [
        {
          kind: 'book',
          key: `book-${b.doubanId}`,
          title,
          author: book?.author || null,
          cover: book?.image || null,
          highlights: b.clippingsCount ?? null,
          href: bookHref(b.owner, b.doubanId),
        },
      ]
    })
  const readers = pickReaders(data.users, PER_KIND).map((u): ShowcaseItem => ({
    kind: 'reader',
    key: `reader-${u.id}`,
    name: u.name,
    avatar: avatarOf(u.avatar),
    href: dashHref(u, 'profile'),
  }))
  return {
    clippings: shuffle(clippings, random),
    books: shuffle(shelf, random),
    readers: shuffle(readers, random),
  }
}

/**
 * Deals the cards into `columns` stacks. Kinds alternate as they are dealt, so
 * each column holds a mix and neighbouring columns start on different kinds.
 * Empty when there is too little to fill every column with two cards.
 */
export function dealShowcase(
  kinds: ReturnType<typeof showcaseItems>,
  columns: number
): ShowcaseItem[][] {
  const queues = [kinds.clippings, kinds.books, kinds.readers].map((q) => [
    ...q,
  ])
  const mixed: ShowcaseItem[] = []
  for (let turn = 0; queues.some((q) => q.length > 0); turn++) {
    const queue = queues[turn % queues.length]
    const next = queue.shift()
    if (next) mixed.push(next)
  }
  const stacks: ShowcaseItem[][] = Array.from({ length: columns }, () => [])
  mixed.forEach((item, i) => stacks[i % columns].push(item))
  return stacks.every((stack) => stack.length >= 2) ? stacks : []
}
