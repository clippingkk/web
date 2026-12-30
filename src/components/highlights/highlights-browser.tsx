'use client'

import Button from '@annatarhe/lake-ui/button'
import EmptyState from '@annatarhe/lake-ui/empty-state'
import IconButton from '@annatarhe/lake-ui/icon-button'
import Menu, { type MenuEntry } from '@annatarhe/lake-ui/menu'
import Popover from '@annatarhe/lake-ui/popover'
import SegmentedControl from '@annatarhe/lake-ui/segmented-control'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  X,
} from 'lucide-react'
import Link from 'next/link'
import type React from 'react'
import { useEffect, useMemo, useState } from 'react'

import { chatFetch } from '@/components/ai-chat/chat-client'
import HighlightCard from '@/components/clipping/highlight-card'
import {
  HighlightsIcon,
  LibraryIcon,
  NoteIcon,
  SearchIcon,
  ShareIcon,
} from '@/components/icons'
import LoadMoreFooter from '@/components/list/load-more-footer'
import Preview from '@/components/preview/preview3'
import type { ShareClipping } from '@/components/preview/share-poster'
import { useMultipleBook } from '@/hooks/book'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useTranslation } from '@/i18n/client'
import {
  formatMonthKey,
  groupHighlights,
  type HighlightBook,
  type HighlightFilters,
  type HighlightItem,
  type HighlightPage,
  HIGHLIGHT_QUERY_MAX,
  HIGHLIGHTS_PAGE_SIZE,
  type HighlightSort,
  highlightSearchParams,
  type HighlightView,
  type HighlightVisibility,
  isFiltered,
} from '@/lib/highlights'
import { cn } from '@/lib/utils'
import { IN_APP_CHANNEL } from '@/services/channel'
import type { WenquBook } from '@/services/wenqu'
import { bookHref, clippingHref } from '@/utils/profile.utils'

import HighlightBookButton from './highlight-book-button'
import MiniCover from './mini-cover'

const hasBook = (bookId: string) => bookId !== '' && bookId !== '0'

export type HighlightsOwner = {
  id: number
  slug: string
  name: string
  avatar: string
}

type HighlightsBrowserProps = {
  owner: HighlightsOwner
  isOwner: boolean
  initialFilters: HighlightFilters
  initialView: HighlightView
  initialPage: HighlightPage
  books: HighlightBook[]
  timeZone: string
  /** Signed out, the app shell's header covers the top 56px. */
  stickyTop: 'top-0' | 'top-14'
}

const filtersKey = (filters: HighlightFilters) =>
  highlightSearchParams(filters).toString()

/**
 * The Highlights page's toolbar and list: search, a book filter, visibility,
 * notes, sort and layout, all kept in the URL, over highlights grouped by
 * month (or by book) that load as the reader scrolls.
 */
function HighlightsBrowser(props: HighlightsBrowserProps) {
  const {
    owner,
    isOwner,
    initialFilters,
    initialView,
    initialPage,
    books,
    timeZone,
    stickyTop,
  } = props
  const { t, i18n } = useTranslation(undefined, 'library')
  const [picked, setFilters] = useState(initialFilters)
  const [view, setView] = useState(initialView)
  const [draft, setDraft] = useState(initialFilters.q)
  const typed = useDebouncedValue(draft.trim(), 300)
  // Typing waits for a pause; clearing the box applies at once.
  const filters = useMemo(
    () => ({ ...picked, q: draft.trim() ? typed : '' }),
    [picked, draft, typed]
  )
  const [sharing, setSharing] = useState<HighlightItem | null>(null)

  const update = (patch: Partial<HighlightFilters>) =>
    setFilters((current) => ({ ...current, ...patch }))

  // The URL keeps the filters, so a link or a reload opens the same list.
  useEffect(() => {
    const query = highlightSearchParams(filters, view).toString()
    const next = `${window.location.pathname}${query ? `?${query}` : ''}`
    if (next !== `${window.location.pathname}${window.location.search}`)
      window.history.replaceState(window.history.state, '', next)
  }, [filters, view])

  const key = filtersKey(filters)
  const initialKey = filtersKey(initialFilters)
  const query = useInfiniteQuery({
    queryKey: ['highlights', owner.id, key],
    queryFn: ({ pageParam }) => {
      const params = highlightSearchParams(filters)
      params.set('uid', String(owner.id))
      params.set('offset', String(pageParam))
      params.set('limit', String(HIGHLIGHTS_PAGE_SIZE))
      return chatFetch<HighlightPage>(`/api/v3/highlights?${params}`)
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.items.length, 0)
      return last.items.length > 0 && loaded < last.total ? loaded : undefined
    },
    initialData:
      key === initialKey
        ? { pages: [initialPage], pageParams: [0] }
        : undefined,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data]
  )
  const total = query.data?.pages[0]?.total ?? 0
  const groups = groupHighlights(items, filters.sort, timeZone)

  const bookIds = useMemo(() => {
    const ids = new Set(items.map((item) => item.bookId))
    if (filters.book) ids.add(filters.book)
    return [...ids].filter((id) => id && id !== '0')
  }, [items, filters.book])
  const { books: wenquBooks } = useMultipleBook(bookIds)
  const bookById = new Map<string, WenquBook>(
    wenquBooks.map((book) => [String(book.doubanId), book])
  )
  const bookTitle = (id: string) =>
    bookById.get(id)?.title ||
    books.find((book) => book.doubanId === id)?.title ||
    items.find((item) => item.bookId === id)?.title ||
    t('highlights.card.untitled')

  const pickBook = (bookId: string) => {
    update({ book: bookId })
    document
      .getElementById('highlights-list')
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const clearAll = () => {
    setDraft('')
    setFilters((current) => ({
      ...current,
      book: '',
      visibility: 'all',
      withNote: false,
    }))
  }

  const chips: { key: string; label: string; clear: () => void }[] = []
  if (filters.book)
    chips.push({
      key: 'book',
      label: bookTitle(filters.book),
      clear: () => update({ book: '' }),
    })
  if (filters.visibility !== 'all')
    chips.push({
      key: 'vis',
      label:
        filters.visibility === 'public'
          ? t('highlights.toolbar.visPublic')
          : t('highlights.toolbar.visPrivate'),
      clear: () => update({ visibility: 'all' }),
    })
  if (filters.withNote)
    chips.push({
      key: 'notes',
      label: t('highlights.toolbar.withNote'),
      clear: () => update({ withNote: false }),
    })
  if (filters.q)
    chips.push({
      key: 'q',
      label: `“${filters.q}”`,
      clear: () => setDraft(''),
    })

  const sortLabels: Record<HighlightSort, string> = {
    newest: t('highlights.toolbar.sortNewest'),
    oldest: t('highlights.toolbar.sortOldest'),
    book: t('highlights.toolbar.sortBook'),
  }
  const sortItems: MenuEntry[] = (
    Object.keys(sortLabels) as HighlightSort[]
  ).map((sort) => ({
    type: 'radio',
    key: sort,
    label: sortLabels[sort],
    checked: filters.sort === sort,
    onSelect: () => update({ sort }),
  }))

  const selectedBook = filters.book
    ? books.find((book) => book.doubanId === filters.book)
    : undefined
  const filtered = isFiltered(filters)
  const shareBook = sharing ? (bookById.get(sharing.bookId) ?? null) : null
  const shareClipping: ShareClipping | null = sharing
    ? {
        id: sharing.id,
        title: sharing.title,
        content: sharing.content,
        createdAt: sharing.createdAt,
        creator: { id: owner.id, name: owner.name, avatar: owner.avatar },
      }
    : null

  return (
    <div id="highlights-list" className="flex scroll-mt-4 flex-col gap-5">
      <div
        className={cn(
          'bg-lake-canvas sticky z-10 -mx-2 flex flex-col gap-2 px-2 py-2',
          stickyTop
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="border-lake-line-strong bg-lake-surface rounded-lake-control focus-within:ring-lake-ring flex h-9 min-w-48 flex-[1_1_15rem] items-center gap-2 border px-2.5 focus-within:ring-2">
            <SearchIcon
              className="text-lake-fg-subtle size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="sr-only">{t('highlights.toolbar.search')}</span>
            <input
              type="search"
              value={draft}
              maxLength={HIGHLIGHT_QUERY_MAX}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                isOwner
                  ? t('highlights.toolbar.searchOwner')
                  : t('highlights.toolbar.searchVisitor', { name: owner.name })
              }
              className="text-lake-fg placeholder:text-lake-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <BookFilter
            books={books}
            bookById={bookById}
            selected={filters.book}
            selectedLabel={
              filters.book
                ? bookTitle(filters.book)
                : t('highlights.toolbar.allBooks')
            }
            onSelect={(book) => update({ book })}
          />
          {isOwner ? (
            <SegmentedControl<HighlightVisibility>
              aria-label={t('highlights.toolbar.visibility')}
              size="sm"
              value={filters.visibility}
              onValueChange={(visibility) => update({ visibility })}
              options={[
                { value: 'all', label: t('highlights.toolbar.visAll') },
                { value: 'public', label: t('highlights.toolbar.visPublic') },
                {
                  value: 'private',
                  label: t('highlights.toolbar.visPrivate'),
                },
              ]}
            />
          ) : null}
          {isOwner ? (
            <Button
              size="sm"
              variant="secondary"
              aria-pressed={filters.withNote}
              leadingIcon={<NoteIcon className="size-4" />}
              onClick={() => update({ withNote: !filters.withNote })}
              className={cn(
                filters.withNote &&
                  'border-lake-accent-text bg-lake-accent-soft text-lake-accent-text'
              )}
            >
              {t('highlights.toolbar.withNote')}
            </Button>
          ) : null}
          <span className="flex-1" />
          <Menu
            label={t('highlights.toolbar.sort')}
            placement="bottom-end"
            items={sortItems}
            trigger={
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={<ArrowDownUp className="size-4" />}
              >
                {sortLabels[filters.sort]}
              </Button>
            }
          />
          <SegmentedControl<HighlightView>
            aria-label={t('highlights.toolbar.layout')}
            size="sm"
            value={view}
            onValueChange={setView}
            options={[
              {
                value: 'grid',
                label: (
                  <span className="sr-only">
                    {t('highlights.toolbar.grid')}
                  </span>
                ),
                icon: <LayoutGrid className="size-4" aria-hidden="true" />,
              },
              {
                value: 'list',
                label: (
                  <span className="sr-only">
                    {t('highlights.toolbar.list')}
                  </span>
                ),
                icon: <List className="size-4" aria-hidden="true" />,
              },
            ]}
          />
        </div>
        {chips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className="text-lake-fg-subtle tabular-nums"
              aria-live="polite"
            >
              {t('highlights.count', { count: total })}
            </span>
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                aria-label={t('highlights.toolbar.removeFilter', {
                  label: chip.label,
                })}
                className="bg-lake-accent-soft text-lake-accent-text focus-visible:ring-lake-ring inline-flex h-6 max-w-60 items-center gap-1 rounded-full pr-1.5 pl-2.5 outline-none focus-visible:ring-2"
              >
                <span className="truncate">{chip.label}</span>
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAll}
              className="text-lake-fg-muted hover:text-lake-fg focus-visible:ring-lake-ring h-6 rounded-sm px-1.5 underline underline-offset-2 outline-none focus-visible:ring-2"
            >
              {t('highlights.toolbar.clearAll')}
            </button>
          </div>
        ) : null}
      </div>

      {filters.book ? (
        <div className="motion-rise border-lake-line bg-lake-surface rounded-lake-panel flex items-center gap-3.5 border p-3.5">
          <MiniCover
            book={bookById.get(filters.book)}
            title={bookTitle(filters.book)}
            className="w-10 shrink-0 [&>span:last-child]:hidden"
          />
          <div className="min-w-0 flex-1">
            <p className="font-reading text-lake-fg truncate text-base font-semibold">
              {bookTitle(filters.book)}
            </p>
            <p className="type-meta truncate">
              {[
                bookById.get(filters.book)?.author,
                selectedBook
                  ? t('highlights.bookCount', { count: selectedBook.count })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            trailingIcon={<ChevronRight className="size-4" />}
            render={<Link href={bookHref(owner.slug, filters.book)} />}
          >
            {t('highlights.openBook')}
          </Button>
        </div>
      ) : null}

      <div
        className={cn(
          'flex flex-col gap-8 transition-opacity duration-200',
          query.isPlaceholderData && 'opacity-60'
        )}
        aria-busy={query.isFetching}
      >
        {groups.map((group) => (
          <section
            key={`${group.kind}:${group.key}`}
            aria-label={
              group.kind === 'month'
                ? formatMonthKey(group.key, i18n.language)
                : bookTitle(group.key)
            }
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-reading text-lake-fg text-lg font-semibold">
                {group.kind === 'month'
                  ? formatMonthKey(group.key, i18n.language)
                  : group.key && group.key !== '0'
                    ? bookTitle(group.key)
                    : t('highlights.noBook')}
              </h2>
              <span className="type-meta tabular-nums">
                {t('highlights.count', { count: group.items.length })}
              </span>
              <span
                aria-hidden="true"
                className="bg-lake-line h-px flex-1 self-center"
              />
            </div>
            <div
              className={cn(
                'grid items-stretch gap-3',
                view === 'grid'
                  ? '@page-md:grid-cols-2 @page-xl:grid-cols-3'
                  : 'max-w-3xl'
              )}
            >
              {group.items.map((item, index) => (
                <HighlightCard
                  key={item.id}
                  clipping={item}
                  extras={item}
                  href={clippingHref(
                    owner.slug,
                    item.id,
                    IN_APP_CHANNEL.clippingFromUser
                  )}
                  showVisibility={isOwner}
                  timeZone={timeZone}
                  frame="panel"
                  size={view === 'list' ? 'lg' : 'md'}
                  clamp
                  index={index}
                  aside={
                    hasBook(item.bookId) ? (
                      <HighlightBookButton
                        bookId={item.bookId}
                        book={bookById.get(item.bookId)}
                        fallbackTitle={item.title}
                        onPick={pickBook}
                      />
                    ) : null
                  }
                  actions={
                    bookById.get(item.bookId) ? (
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label={t('highlights.card.share')}
                        icon={<ShareIcon className="size-4" />}
                        onClick={() => setSharing(item)}
                      />
                    ) : null
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {items.length === 0 && !query.isFetching ? (
        filtered ? (
          <EmptyState
            icon={<HighlightsIcon className="size-6" />}
            title={t('highlights.empty.title')}
            description={t('highlights.empty.description')}
            action={
              <Button variant="secondary" size="sm" onClick={clearAll}>
                {t('highlights.empty.clear')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<HighlightsIcon className="size-6" />}
            title={
              isOwner
                ? t('highlights.empty.ownerTitle')
                : t('highlights.empty.visitorTitle')
            }
            description={
              isOwner
                ? t('highlights.empty.ownerDescription')
                : t('highlights.empty.visitorDescription', {
                    name: owner.name,
                  })
            }
          />
        )
      ) : (
        <LoadMoreFooter
          hasMore={query.hasNextPage}
          loading={query.isFetchingNextPage}
          onLoadMore={() => query.fetchNextPage()}
          showEnd={items.length > HIGHLIGHTS_PAGE_SIZE}
        />
      )}

      {shareClipping ? (
        <Preview
          visible
          onCancel={() => setSharing(null)}
          clipping={shareClipping}
          book={shareBook}
        />
      ) : null}
    </div>
  )
}

type BookFilterProps = {
  books: HighlightBook[]
  bookById: Map<string, WenquBook>
  selected: string
  selectedLabel: string
  onSelect: (bookId: string) => void
}

function BookFilter(props: BookFilterProps) {
  const { books, bookById, selected, selectedLabel, onSelect } = props
  const { t } = useTranslation(undefined, 'library')
  const [find, setFind] = useState('')
  const needle = find.trim().toLowerCase()
  const shown = needle
    ? books.filter((book) =>
        (bookById.get(book.doubanId)?.title || book.title)
          .toLowerCase()
          .includes(needle)
      )
    : books
  const total = books.reduce((n, book) => n + book.count, 0)

  const option = (
    close: () => void,
    id: string,
    title: string,
    sub: string,
    count: number
  ) => {
    const on = selected === id
    return (
      <button
        key={id || 'all'}
        type="button"
        aria-pressed={on}
        onClick={() => {
          onSelect(id)
          close()
        }}
        className={cn(
          'hover:bg-lake-surface-muted rounded-lake-control focus-visible:ring-lake-ring flex min-h-10 w-full items-center gap-2.5 px-2 py-1 text-left outline-none focus-visible:ring-2',
          on && 'bg-lake-accent-soft'
        )}
      >
        {id ? (
          <MiniCover
            book={bookById.get(id)}
            title={title}
            className="w-5 shrink-0 px-0 py-0 [&>span:last-child]:hidden"
          />
        ) : (
          <LibraryIcon
            className="text-lake-fg-subtle size-5 shrink-0"
            aria-hidden="true"
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="text-lake-fg truncate text-sm">{title}</span>
          {sub ? (
            <span className="text-lake-fg-subtle truncate text-xs">{sub}</span>
          ) : null}
        </span>
        <span className="text-lake-fg-subtle text-xs tabular-nums">
          {count.toLocaleString()}
        </span>
      </button>
    )
  }

  return (
    <Popover
      label={t('highlights.toolbar.book')}
      placement="bottom-start"
      className="w-72 p-1.5"
      trigger={
        <Button
          size="sm"
          variant="secondary"
          leadingIcon={<LibraryIcon className="size-4" />}
          trailingIcon={<ChevronDown className="size-4" />}
          className={cn(
            selected && 'border-lake-accent-text text-lake-accent-text'
          )}
        >
          <span className="max-w-40 truncate">{selectedLabel}</span>
        </Button>
      }
    >
      {({ close }) => (
        <div className="flex flex-col gap-1">
          {books.length > 8 ? (
            <input
              type="search"
              value={find}
              onChange={(event) => setFind(event.target.value)}
              placeholder={t('highlights.toolbar.findBook')}
              aria-label={t('highlights.toolbar.findBook')}
              className="border-lake-line bg-lake-surface text-lake-fg placeholder:text-lake-fg-subtle rounded-lake-control focus-visible:ring-lake-ring mb-1 h-8 border px-2.5 text-sm outline-none focus-visible:ring-2"
            />
          ) : null}
          <div className="flex max-h-80 flex-col overflow-y-auto">
            {needle
              ? null
              : option(
                  close,
                  '',
                  t('highlights.toolbar.allBooks'),
                  t('highlights.toolbar.bookCount', { count: books.length }),
                  total
                )}
            {shown.map((book) =>
              option(
                close,
                book.doubanId,
                bookById.get(book.doubanId)?.title || book.title,
                bookById.get(book.doubanId)?.author ?? '',
                book.count
              )
            )}
            {shown.length === 0 ? (
              <p className="type-meta px-2 py-3">
                {t('highlights.toolbar.noBooks')}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </Popover>
  )
}

export default HighlightsBrowser
