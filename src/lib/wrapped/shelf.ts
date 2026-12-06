import type { WenquBook } from '@/services/wenqu'

import type { WrappedBook } from './stats'

type ShelfBook = Pick<
  WenquBook,
  'title' | 'author' | 'rating' | 'pubdate' | 'totalPages' | 'tags'
>

/** What Wenqu's book records add to the year: who, how long, how loved, how old. */
export type WrappedShelf = {
  /** How many of the year's books Wenqu knows. */
  known: number
  author: { name: string; highlights: number; books: number } | null
  pages: { total: number; longest: { title: string; pages: number } } | null
  rating: {
    average: number
    rated: number
    top: { title: string; rating: number }
  } | null
  published: {
    oldest: { title: string; year: number }
    newest: { title: string; year: number }
  } | null
  /** The subjects the year's books share, most common first. */
  tags: string[]
}

const TAGS = 5

/** `[美]约翰·斯坦贝克` and `（美）…` read better without the country. */
export function authorName(author: string) {
  return author
    .trim()
    .replace(/^[[(（【〔][^\])）】〕]{1,8}[\])）】〕]\s*/, '')
    .trim()
}

function publishedYear(pubdate: string | undefined) {
  const year = Number(/\d{4}/.exec(pubdate ?? '')?.[0])
  return year >= 1000 && year <= 2100 ? year : null
}

/**
 * Totals across the year's books. Every figure counts only the books that
 * have it, so a missing page count or rating never reads as zero.
 */
export function buildShelf(
  books: readonly WrappedBook[],
  wenqu: ReadonlyMap<string, ShelfBook>
): WrappedShelf {
  const authors = new Map<
    string,
    { name: string; highlights: number; books: number }
  >()
  const tags = new Map<string, number>()
  let known = 0
  let pages = 0
  let longest: { title: string; pages: number } | null = null
  let ratingSum = 0
  let rated = 0
  let top: { title: string; rating: number } | null = null
  let oldest: { title: string; year: number } | null = null
  let newest: { title: string; year: number } | null = null

  for (const book of books) {
    const meta = book.doubanId ? wenqu.get(book.doubanId) : undefined
    if (!meta) continue
    known++
    const title = meta.title || book.title

    const name = authorName(meta.author ?? '')
    if (name) {
      const entry = authors.get(name) ?? { name, highlights: 0, books: 0 }
      entry.highlights += book.count
      entry.books++
      authors.set(name, entry)
    }

    if (meta.totalPages > 0) {
      pages += meta.totalPages
      if (!longest || meta.totalPages > longest.pages)
        longest = { title, pages: meta.totalPages }
    }

    if (meta.rating > 0) {
      ratingSum += meta.rating
      rated++
      if (!top || meta.rating > top.rating) top = { title, rating: meta.rating }
    }

    const year = publishedYear(meta.pubdate)
    if (year) {
      if (!oldest || year < oldest.year) oldest = { title, year }
      if (!newest || year > newest.year) newest = { title, year }
    }

    for (const tag of new Set((meta.tags ?? []).map((t) => t.trim()))) {
      // A tag that only repeats the title or the author says nothing new.
      if (!tag || tag === title || tag === name) continue
      tags.set(tag, (tags.get(tag) ?? 0) + 1)
    }
  }

  const author = [...authors.values()].toSorted(
    (a, b) => b.highlights - a.highlights
  )[0]

  return {
    known,
    author: author ?? null,
    pages: longest ? { total: pages, longest } : null,
    rating: top
      ? { average: Math.round((ratingSum / rated) * 10) / 10, rated, top }
      : null,
    published: oldest && newest ? { oldest, newest } : null,
    tags: [...tags.entries()]
      .toSorted((a, b) => b[1] - a[1])
      .slice(0, TAGS)
      .map(([tag]) => tag),
  }
}
