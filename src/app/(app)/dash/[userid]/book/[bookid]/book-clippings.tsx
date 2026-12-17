'use client'

import SegmentedControl from '@annatarhe/lake-ui/segmented-control'
import { useApolloClient } from '@apollo/client/react'
import { LayoutGrid, MessageSquareText, Rows3 } from 'lucide-react'
import { useCallback, useState } from 'react'

import { clippingRef } from '@/components/ai-chat/chat-actions'
import { attachToChat } from '@/components/ai-chat/chat-bridge'
import { chatFetch } from '@/components/ai-chat/chat-client'
import HighlightCard from '@/components/clipping/highlight-card'
import LoadMoreFooter from '@/components/list/load-more-footer'
import MasonryGrid from '@/components/list/masonry-grid'
import { BookShelfDocument, type BookShelfQuery } from '@/gql/graphql'
import { useTranslation } from '@/i18n/client'
import { type ClippingExtras, extrasPath } from '@/lib/clipping-extras'
import { cn } from '@/lib/utils'
import { IN_APP_CHANNEL } from '@/services/channel'
import { clippingHref } from '@/utils/profile.utils'

type BookClipping = BookShelfQuery['book']['clippings'][number]
type Order = 'newest' | 'oldest'
type Layout = 'grid' | 'list'

/**
 * The API pages newest-first by offset. "Oldest" walks the same pages from
 * the end and reverses each one, so ordering covers the whole book rather
 * than only what happens to be loaded.
 */
export function pageWindow(
  order: Order,
  loaded: number,
  total: number,
  pageSize: number
): { offset: number; limit: number } | null {
  if (loaded >= total) return null
  if (order === 'newest') return { offset: loaded, limit: pageSize }
  const end = total - loaded
  const offset = Math.max(0, end - pageSize)
  return { offset, limit: end - offset }
}

type BookClippingsProps = {
  bookId: number
  uid: number
  slug: string
  bookTitle: string
  totalCount: number
  initialClippings: BookClipping[]
  /** Source, notes and counts for the first page, read by the server. */
  initialExtras: ClippingExtras[]
  pageSize: number
  isOwner: boolean
  /** Signed in: a highlight can go to the chat beside the page. */
  canAsk: boolean
  doubanId: string
}

function byId(list: ClippingExtras[]) {
  return Object.fromEntries(list.map((e) => [e.id, e])) as Record<
    number,
    ClippingExtras
  >
}

function BookClippings(props: BookClippingsProps) {
  const {
    bookId,
    uid,
    slug,
    bookTitle,
    totalCount,
    initialClippings,
    initialExtras,
    pageSize,
    isOwner,
    canAsk,
    doubanId,
  } = props
  const { t } = useTranslation(undefined, 'library')
  const client = useApolloClient()
  const [order, setOrder] = useState<Order>('newest')
  const [layout, setLayout] = useState<Layout>('grid')
  const [items, setItems] = useState(initialClippings)
  const [loading, setLoading] = useState(false)
  const [extras, setExtras] = useState(() => byId(initialExtras))

  // Cards first, then their extras: a slow count never holds up a page.
  const loadExtras = useCallback(async (page: BookClipping[]) => {
    const ids = page.map((c) => c.id)
    if (!ids.length) return
    try {
      const { items } = await chatFetch<{ items: ClippingExtras[] }>(
        extrasPath(ids)
      )
      setExtras((current) => ({ ...current, ...byId(items) }))
    } catch {
      // the cards stand without them
    }
  }, [])

  const fetchPage = useCallback(
    async (nextOrder: Order, loaded: number) => {
      const window = pageWindow(nextOrder, loaded, totalCount, pageSize)
      if (!window) return []
      const { data } = await client.query({
        query: BookShelfDocument,
        variables: { id: bookId, uid, pagination: window },
        fetchPolicy: 'network-only',
      })
      const page = data?.book.clippings ?? []
      void loadExtras(page.filter((c) => !extras[c.id]))
      return nextOrder === 'oldest' ? [...page].reverse() : page
    },
    [client, bookId, uid, totalCount, pageSize, loadExtras, extras]
  )

  const loadMore = useCallback(async () => {
    if (loading) return
    setLoading(true)
    try {
      const page = await fetchPage(order, items.length)
      setItems((current) => {
        const seen = new Set(current.map((c) => c.id))
        return [...current, ...page.filter((c) => !seen.has(c.id))]
      })
    } finally {
      setLoading(false)
    }
  }, [fetchPage, order, items.length, loading])

  const onOrderChange = useCallback(
    async (next: Order) => {
      if (next === order) return
      setOrder(next)
      if (next === 'newest') {
        setItems(initialClippings)
        return
      }
      setItems([])
      setLoading(true)
      try {
        setItems(await fetchPage(next, 0))
      } finally {
        setLoading(false)
      }
    },
    [order, initialClippings, fetchPage]
  )

  const renderCard = (
    clipping: BookClipping,
    variant: 'grid' | 'list',
    index: number
  ) => (
    <HighlightCard
      clipping={clipping}
      extras={extras[clipping.id]}
      showVisibility={isOwner}
      href={clippingHref(slug, clipping.id, IN_APP_CHANNEL.clippingFromBook)}
      clamp={variant === 'grid'}
      marker={index === 0 && order === 'newest'}
      index={index < pageSize ? index : undefined}
      className={cn(
        variant === 'grid'
          ? 'rounded-lake-panel border-lake-line bg-lake-surface shadow-lake-card border p-5'
          : 'border-lake-line border-b py-6 last:border-b-0'
      )}
      actions={
        canAsk ? (
          <button
            type="button"
            onClick={() =>
              attachToChat(
                clippingRef({
                  id: clipping.id,
                  book: {
                    title: bookTitle,
                    doubanId,
                    author: null,
                    cover: null,
                  },
                })
              )
            }
            className="text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg focus-visible:ring-lake-ring rounded-lake-control inline-flex h-7 items-center gap-1.5 px-2 transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            {t('book.ask')}
          </button>
        ) : null
      }
    />
  )

  return (
    <section aria-labelledby="book-highlights" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        {/* the Highlights tab above names this section on screen */}
        <h2 id="book-highlights" className="sr-only">
          {t('book.highlightsTitle')}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            aria-label={t('book.order.label')}
            size="sm"
            value={order}
            onValueChange={onOrderChange}
            options={[
              { value: 'newest', label: t('book.order.newest') },
              { value: 'oldest', label: t('book.order.oldest') },
            ]}
          />
          <SegmentedControl
            aria-label={t('book.layout.label')}
            size="sm"
            value={layout}
            onValueChange={setLayout}
            options={[
              {
                value: 'grid',
                label: t('book.layout.grid'),
                icon: <LayoutGrid className="size-4" />,
              },
              {
                value: 'list',
                label: t('book.layout.list'),
                icon: <Rows3 className="size-4" />,
              },
            ]}
          />
        </div>
      </div>

      {layout === 'grid' ? (
        <MasonryGrid
          items={items}
          getKey={(c) => c.id}
          estimateHeight={(c) => 120 + Math.min(c.content.length, 600)}
          renderItem={(c) => renderCard(c, 'grid', items.indexOf(c))}
        />
      ) : (
        <div className="mx-auto w-full max-w-3xl">
          {items.map((c, index) => (
            <div key={c.id}>{renderCard(c, 'list', index)}</div>
          ))}
        </div>
      )}

      <LoadMoreFooter
        hasMore={items.length < totalCount}
        loading={loading}
        onLoadMore={loadMore}
        showEnd={totalCount > pageSize}
      />
    </section>
  )
}

export default BookClippings
