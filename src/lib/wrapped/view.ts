import type { WenquBook } from '@/services/wenqu'

import { authorName, buildShelf, type WrappedShelf } from './shelf'
import type { WrappedBook, WrappedStats } from './stats'

/** How many books get a row on the "most highlighted" page. */
export const TOP_BOOKS = 5

type Cover = Pick<WenquBook, 'image' | 'title' | 'author' | 'edges'>

export type WrappedBookView = WrappedBook & {
  /** Wenqu's title when it knows the book, else the Kindle title. */
  name: string
  author: string
  press: string
  publishedYear: string
  rating: number
  pages: number
  cover: Cover | null
}

export type WrappedPassageView = {
  id: number
  content: string
  /** Local date, `YYYY-MM-DD`. */
  day: string
  book: string
  author: string
}

/** Everything the story draws, small enough to hand to the client. */
export type WrappedView = {
  owner: { id: number; name: string; avatar: string; slug: string }
  /** The reader is looking at their own year: private highlights count. */
  isOwner: boolean
  year: number
  highlights: number
  booksCount: number
  activeDays: number
  months: number[]
  weekdays: number[]
  streak: WrappedStats['streak']
  busiestDay: WrappedStats['busiestDay']
  topBooks: WrappedBookView[]
  shelf: WrappedShelf
  /** Last year's count, when there was one to compare with. */
  previous: { year: number; count: number } | null
  /** Every year with highlights, oldest first, the report's year included. */
  history: { year: number; count: number }[]
  allTime: number
  passages: WrappedPassageView[]
}

function describe(
  book: WrappedBook,
  wenqu: ReadonlyMap<string, WenquBook>
): WrappedBookView {
  const meta = book.doubanId ? wenqu.get(book.doubanId) : undefined
  return {
    ...book,
    name: meta?.title || book.title,
    author: authorName(meta?.author ?? ''),
    press: meta?.press ?? '',
    publishedYear: /\d{4}/.exec(meta?.pubdate ?? '')?.[0] ?? '',
    rating: meta?.rating ?? 0,
    pages: meta?.totalPages ?? 0,
    cover: meta?.image
      ? {
          image: meta.image,
          title: meta.title,
          author: meta.author,
          edges: meta.edges,
        }
      : null,
  }
}

export function toWrappedView(input: {
  owner: WrappedView['owner']
  isOwner: boolean
  stats: WrappedStats
  history: { year: number; count: number }[]
  passages: { id: number; content: string; bookKey: string; day: string }[]
  wenqu: ReadonlyMap<string, WenquBook>
}): WrappedView {
  const { owner, isOwner, stats, passages, wenqu } = input
  const books = new Map(stats.books.map((book) => [book.key, book]))
  // The report's own year comes from the statistics, so the page's numbers
  // agree with each other; the loader counts every year in the same zone.
  const history = [
    ...input.history.filter((entry) => entry.year !== stats.year),
    ...(stats.highlights > 0
      ? [{ year: stats.year, count: stats.highlights }]
      : []),
  ].toSorted((a, b) => a.year - b.year)
  const previous = history.find((entry) => entry.year === stats.year - 1)

  return {
    owner,
    isOwner,
    year: stats.year,
    highlights: stats.highlights,
    booksCount: stats.books.length,
    activeDays: stats.activeDays,
    months: stats.months,
    weekdays: stats.weekdays,
    streak: stats.streak,
    busiestDay: stats.busiestDay,
    topBooks: stats.books
      .slice(0, TOP_BOOKS)
      .map((book) => describe(book, wenqu)),
    shelf: buildShelf(stats.books, wenqu),
    previous: previous && previous.count > 0 ? previous : null,
    history,
    allTime: history.reduce((sum, entry) => sum + entry.count, 0),
    passages: passages.flatMap((passage) => {
      const book = books.get(passage.bookKey)
      if (!book) return []
      const view = describe(book, wenqu)
      return [
        {
          id: passage.id,
          content: passage.content,
          day: passage.day,
          book: view.name,
          author: view.author,
        },
      ]
    }),
  }
}

/** The story's pages, in order. Pages with nothing to say are left out. */
export type WrappedPage =
  | 'cover'
  | 'numbers'
  | 'rhythm'
  | 'book'
  | 'top'
  | 'shelf'
  | 'habits'
  | 'passage'
  | 'summary'

export function wrappedPages(view: WrappedView): WrappedPage[] {
  const { shelf } = view
  const facts = [
    shelf.author,
    shelf.pages,
    shelf.rating,
    shelf.published,
    shelf.tags.length > 0,
  ].filter(Boolean).length
  const pages: (WrappedPage | false)[] = [
    'cover',
    'numbers',
    'rhythm',
    view.topBooks.length > 0 && 'book',
    view.topBooks.length > 1 && 'top',
    facts >= 2 && 'shelf',
    'habits',
    view.passages.length > 0 && 'passage',
    'summary',
  ]
  return pages.filter((page): page is WrappedPage => page !== false)
}
