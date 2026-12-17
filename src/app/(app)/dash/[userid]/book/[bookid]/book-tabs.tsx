'use client'

import type React from 'react'
import { useRef, useState } from 'react'

import type { CommentItemData } from '@/components/comment/comment-item'
import CommentThread from '@/components/comment/comment-thread'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import { BOOK_TABS_ID, type BookTab, useBookTab } from './book-tab'

type BookTabsProps = {
  doubanId: string
  bookTitle: string
  highlightsCount: number
  /** The book's highlights, rendered by the page. */
  highlights: React.ReactNode
  /** Douban's summary, author and facts, rendered by the page. */
  about: React.ReactNode
  /** The owner's AI summary; other readers get no tab for it. */
  aiSummary?: React.ReactNode
  initialComments: CommentItemData[]
  commentsCount: number
  commentsPageSize: number
  viewer: {
    id: number
    name: string
    avatar?: string | null
    isPremium: boolean
    isAdmin: boolean
  } | null
}

/** Highlights, About, Discussion and the AI summary, under the book header. */
function BookTabs(props: BookTabsProps) {
  const {
    doubanId,
    bookTitle,
    highlightsCount,
    highlights,
    about,
    aiSummary,
    initialComments,
    commentsCount,
    commentsPageSize,
    viewer,
  } = props
  const { t } = useTranslation(undefined, 'library')
  const [requested, setTab] = useBookTab()
  const [count, setCount] = useState(commentsCount)
  const tabRefs = useRef(new Map<BookTab, HTMLButtonElement>())

  const items: { value: BookTab; label: string; count?: number }[] = [
    {
      value: 'highlights',
      label: t('book.tabs.highlights'),
      count: highlightsCount,
    },
    { value: 'about', label: t('book.tabs.about') },
    { value: 'discussion', label: t('book.tabs.discussion'), count },
    ...(aiSummary ? [{ value: 'ai' as const, label: t('book.tabs.ai') }] : []),
  ]
  const tab = items.some((item) => item.value === requested)
    ? requested
    : 'highlights'

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const index = items.findIndex((item) => item.value === tab)
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % items.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : null
    if (next === null) return
    event.preventDefault()
    const value = items[next].value
    setTab(value)
    tabRefs.current.get(value)?.focus()
  }

  const panel = (value: BookTab, children: React.ReactNode) => (
    <div
      role="tabpanel"
      id={`book-panel-${value}`}
      aria-labelledby={`book-tab-${value}`}
      hidden={tab !== value}
      className="motion-swap-in"
    >
      {children}
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
      <div
        id={BOOK_TABS_ID}
        role="tablist"
        aria-label={t('book.tabs.label')}
        className="bg-lake-surface-muted rounded-lake-control flex scroll-mt-24 gap-0.5 overflow-x-auto p-1"
      >
        {items.map((item) => {
          const selected = item.value === tab
          return (
            <button
              key={item.value}
              ref={(node) => {
                if (node) tabRefs.current.set(item.value, node)
                else tabRefs.current.delete(item.value)
              }}
              type="button"
              role="tab"
              id={`book-tab-${item.value}`}
              aria-selected={selected}
              aria-controls={`book-panel-${item.value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(item.value)}
              onKeyDown={onKeyDown}
              className={cn(
                'focus-visible:ring-lake-ring h-8 min-w-0 flex-1 rounded-lake-control px-3 text-sm whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2',
                selected
                  ? 'bg-lake-surface-raised text-lake-fg shadow-lake-card font-medium'
                  : 'text-lake-fg-muted hover:text-lake-fg'
              )}
            >
              {item.label}
              {item.count ? (
                <span className="text-lake-fg-subtle ml-1.5 text-xs font-normal tabular-nums">
                  {item.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      {panel('highlights', highlights)}
      {panel('about', about)}
      {panel(
        'discussion',
        <div className="max-w-2xl">
          <CommentThread
            target={{ kind: 'book', doubanId }}
            headingId="book-discussion-title"
            bookTitle={bookTitle}
            initialItems={initialComments}
            initialCount={commentsCount}
            pageSize={commentsPageSize}
            viewer={viewer}
            onCountChange={setCount}
          />
        </div>
      )}
      {aiSummary ? panel('ai', aiSummary) : null}
    </div>
  )
}

export default BookTabs
