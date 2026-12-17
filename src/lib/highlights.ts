/**
 * The Highlights page's filters and list shape, shared by the page, its client
 * list and `GET /api/v3/highlights`. Everything here is pure.
 */

export const HIGHLIGHT_SORTS = ['newest', 'oldest', 'book'] as const
export type HighlightSort = (typeof HIGHLIGHT_SORTS)[number]

export const HIGHLIGHT_VISIBILITIES = ['all', 'public', 'private'] as const
export type HighlightVisibility = (typeof HIGHLIGHT_VISIBILITIES)[number]

export const HIGHLIGHT_VIEWS = ['grid', 'list'] as const
export type HighlightView = (typeof HIGHLIGHT_VIEWS)[number]

export const HIGHLIGHTS_PAGE_SIZE = 24
export const HIGHLIGHT_QUERY_MAX = 100

export type HighlightFilters = {
  /** A Douban id; empty for every book. */
  book: string
  /** Only the owner filters by visibility; others always see public ones. */
  visibility: HighlightVisibility
  /** Only highlights with a Kindle note (the owner's own filter). */
  withNote: boolean
  /** PGroonga search over the quote and the book's Kindle title. */
  q: string
  sort: HighlightSort
}

export const DEFAULT_HIGHLIGHT_FILTERS: HighlightFilters = {
  book: '',
  visibility: 'all',
  withNote: false,
  q: '',
  sort: 'newest',
}

export type HighlightSource = 'kindle' | 'weread' | 'unknown'

export type HighlightReaction = {
  symbol: string
  count: number
  /** The viewer reacted with this symbol. */
  mine: boolean
}

export type HighlightItem = {
  id: number
  content: string
  /** The book's title as Kindle wrote it, for books Wenqu doesn't know. */
  title: string
  bookId: string
  pageAt: string
  createdAt: string
  visible: boolean
  source: HighlightSource
  /** The owner's Kindle note on it; never sent to anyone else. */
  note: string | null
  comments: number
  reactions: HighlightReaction[]
}

export type HighlightPage = {
  items: HighlightItem[]
  /** How many highlights match the filters. */
  total: number
}

export type HighlightBook = {
  doubanId: string
  /** The Kindle title, until Wenqu's metadata arrives. */
  title: string
  count: number
}

export type HighlightStats = {
  total: number
  thisMonth: number
  books: number
  booksThisYear: number
  thisYear: number
  /** The owner's alone: null for anyone else. */
  notes: number | null
  private: number | null
}

type ParamSource =
  | URLSearchParams
  | Record<string, string | string[] | undefined>

function param(source: ParamSource, key: string) {
  if (source instanceof URLSearchParams) return source.get(key) ?? ''
  const value = source[key]
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

function oneOf<T extends string>(
  values: readonly T[],
  value: string,
  fallback: T
) {
  return (values as readonly string[]).includes(value) ? (value as T) : fallback
}

/** Reads filters from a URL's query, ignoring anything it doesn't know. */
export function parseHighlightFilters(source: ParamSource): HighlightFilters {
  const book = param(source, 'book').trim()
  return {
    book: /^\d{1,20}$/.test(book) ? book : '',
    visibility: oneOf(HIGHLIGHT_VISIBILITIES, param(source, 'vis'), 'all'),
    withNote: param(source, 'notes') === '1',
    q: param(source, 'q').trim().slice(0, HIGHLIGHT_QUERY_MAX),
    sort: oneOf(HIGHLIGHT_SORTS, param(source, 'sort'), 'newest'),
  }
}

export function parseHighlightView(source: ParamSource): HighlightView {
  return oneOf(HIGHLIGHT_VIEWS, param(source, 'view'), 'grid')
}

/** The query string for filters and a view, leaving defaults out. */
export function highlightSearchParams(
  filters: HighlightFilters,
  view: HighlightView = 'grid'
) {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.book) params.set('book', filters.book)
  if (filters.visibility !== 'all') params.set('vis', filters.visibility)
  if (filters.withNote) params.set('notes', '1')
  if (filters.sort !== 'newest') params.set('sort', filters.sort)
  if (view !== 'grid') params.set('view', view)
  return params
}

export function isFiltered(filters: HighlightFilters) {
  return Boolean(
    filters.book ||
    filters.q ||
    filters.withNote ||
    filters.visibility !== 'all'
  )
}

export type HighlightGroup = {
  key: string
  /** A month (`2026-12`) or a Douban id, by the sort. */
  kind: 'month' | 'book'
  items: HighlightItem[]
}

/** The month a highlight was made in, in the reader's time zone: `2026-12`. */
export function monthKey(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(iso))
  const year = parts.find((p) => p.type === 'year')?.value ?? '0000'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  return `${year}-${month}`
}

/**
 * Splits a page of highlights into runs by month, or by book when sorted by
 * book. The server already orders them, so a group never repeats.
 */
export function groupHighlights(
  items: HighlightItem[],
  sort: HighlightSort,
  timeZone: string
): HighlightGroup[] {
  const kind = sort === 'book' ? 'book' : 'month'
  const groups: HighlightGroup[] = []
  for (const item of items) {
    const key =
      kind === 'book' ? item.bookId : monthKey(item.createdAt, timeZone)
    const last = groups.at(-1)
    if (last?.key === key) last.items.push(item)
    else groups.push({ key, kind, items: [item] })
  }
  return groups
}

/** `2026-12` as "December 2026" in the reader's language. */
export function formatMonthKey(key: string, locale: string) {
  const [year, month] = key.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 15)))
}

/** How far `timeZone`'s wall clock is ahead of UTC at `at`, in ms. */
function zoneOffset(at: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value])
  )
  const wall = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  )
  return wall - Math.floor(at.getTime() / 1000) * 1000
}

/** Midnight on the 1st of a month in `timeZone`, as an instant. */
function zonedMonthStart(year: number, month: number, timeZone: string) {
  const wall = Date.UTC(year, month - 1, 1)
  const first = wall - zoneOffset(new Date(wall), timeZone)
  return new Date(wall - zoneOffset(new Date(first), timeZone))
}

/** When this month and this year began for a reader in `timeZone`. */
export function periodStarts(now: Date, timeZone: string) {
  const [year, month] = monthKey(now.toISOString(), timeZone)
    .split('-')
    .map(Number)
  return {
    month: zonedMonthStart(year, month, timeZone),
    year: zonedMonthStart(year, 1, timeZone),
  }
}
