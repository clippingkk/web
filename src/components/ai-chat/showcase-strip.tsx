'use client'

import Avatar from '@annatarhe/lake-ui/avatar'
import { useEffect, useRef, useState } from 'react'

import { useReducedMotion } from '@/components/wrapped/use-reduced-motion'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

import type { ShowcaseItem } from './showcase-data'

type ShowcaseStripProps = {
  stacks: ShowcaseItem[][]
  /** A card was picked: the question to put in the composer. */
  onPick: (question: string) => void
}

/** How often one card somewhere in the strip gives way to the next. */
const SWAP_EVERY_MS = 2800

type Column = { index: number; leaving: number | null }

/**
 * Public highlights, books and readers in a row of stacks. Every few seconds a
 * random stack shows its next card; hovering or focusing the strip holds still,
 * and with reduced motion nothing moves at all.
 */
function ShowcaseStrip({ stacks, onPick }: ShowcaseStripProps) {
  const { t } = useTranslation(undefined, 'chat')
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(false)
  const [columns, setColumns] = useState<Column[]>(() =>
    stacks.map(() => ({ index: 0, leaving: null }))
  )
  const lastColumn = useRef(-1)

  useEffect(() => {
    if (reduced || paused || stacks.length === 0) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      // Only the columns showing on this screen (two on a phone).
      const visible = window.matchMedia('(min-width: 768px)').matches
        ? stacks.length
        : Math.min(2, stacks.length)
      let column = Math.floor(Math.random() * visible)
      if (column === lastColumn.current && visible > 1) {
        column = (column + 1) % visible
      }
      lastColumn.current = column
      setColumns((current) =>
        current.map((c, i) =>
          i === column
            ? { index: (c.index + 1) % stacks[i].length, leaving: c.index }
            : c
        )
      )
    }, SWAP_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [reduced, paused, stacks])

  if (stacks.length === 0) return null

  const question = (item: ShowcaseItem) => {
    switch (item.kind) {
      case 'clipping':
        return t('showcase.askClipping', {
          quote:
            item.content.length > 80
              ? `${item.content.slice(0, 79)}…`
              : item.content,
        })
      case 'book':
        return t('showcase.askBook', { title: item.title })
      case 'reader':
        return t('showcase.askReader', { name: item.name })
    }
  }

  return (
    <section aria-label={t('showcase.label')}>
      {/* Holding still while the pointer or focus is inside; the cards are the controls. */}
      <div
        className="flex flex-col gap-4"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setPaused(false)
        }}
      >
        <div className="text-lake-fg-subtle flex items-baseline justify-between gap-4 text-xs">
          <span className="type-eyebrow">{t('showcase.label')}</span>
          <span>{t('showcase.hint')}</span>
        </div>
        <ul className="@page-md:grid-cols-4 @page-md:gap-4 grid grid-cols-2 gap-3">
          {stacks.map((stack, i) => {
            const column = columns[i] ?? { index: 0, leaving: null }
            const item = stack[column.index]
            const leaving =
              column.leaving === null ? null : (stack[column.leaving] ?? null)
            return (
              <li
                key={i}
                className={cn(
                  'relative h-44 @page-sm:h-48',
                  i >= 2 && 'hidden @page-md:block'
                )}
              >
                {leaving ? (
                  <div
                    key={`out-${leaving.key}-${column.index}`}
                    aria-hidden="true"
                    className="motion-swap-out pointer-events-none absolute inset-0"
                    onAnimationEnd={() =>
                      setColumns((current) =>
                        current.map((c, j) =>
                          j === i ? { ...c, leaving: null } : c
                        )
                      )
                    }
                  >
                    <ShowcaseCard item={leaving} />
                  </div>
                ) : null}
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onPick(question(item))}
                  className={cn(
                    'focus-visible:ring-lake-ring absolute inset-0 rounded-lake-panel text-left outline-none focus-visible:ring-2',
                    column.leaving !== null && 'motion-swap-in'
                  )}
                >
                  <ShowcaseCard item={item} />
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

function ShowcaseCard({ item }: { item: ShowcaseItem }) {
  const { t } = useTranslation(undefined, 'chat')
  const frame =
    'rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong flex h-full flex-col overflow-hidden border p-4 transition-colors duration-200'

  switch (item.kind) {
    case 'clipping':
      return (
        <span className={cn(frame, 'justify-between gap-3')}>
          <span className="font-reading text-lake-fg line-clamp-4 text-[0.9375rem] leading-relaxed">
            {item.content}
          </span>
          <span className="text-lake-fg-subtle truncate text-xs">
            {item.bookTitle ? `${item.bookTitle} · ` : ''}
            {t('showcase.highlightedBy', { name: item.readerName })}
          </span>
        </span>
      )
    case 'book':
      return (
        <span className={cn(frame, 'flex-row items-center gap-4')}>
          {item.cover ? (
            <img
              src={item.cover}
              alt=""
              loading="lazy"
              className="h-28 w-[4.75rem] shrink-0 rounded-sm object-cover shadow-[inset_3px_0_0_rgb(0_0_0/0.2)]"
            />
          ) : (
            <span
              aria-hidden="true"
              className="bg-lake-surface-muted border-lake-line font-reading text-lake-fg-muted flex h-28 w-[4.75rem] shrink-0 items-end rounded-sm border p-2 text-[0.625rem] leading-tight"
            >
              {item.title}
            </span>
          )}
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-reading text-lake-fg line-clamp-2 text-base font-semibold">
              {item.title}
            </span>
            {item.author ? (
              <span className="text-lake-fg-muted truncate text-xs">
                {item.author}
              </span>
            ) : null}
            {item.highlights ? (
              <span className="text-lake-fg-subtle text-xs">
                {t('showcase.bookHighlights', { count: item.highlights })}
              </span>
            ) : null}
          </span>
        </span>
      )
    case 'reader':
      return (
        <span className={cn(frame, 'flex-row items-center gap-4')}>
          <Avatar
            src={item.avatar ?? undefined}
            name={item.name}
            size="lg"
            className="shrink-0"
          />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-lake-fg truncate text-base font-semibold">
              {item.name}
            </span>
            <span className="text-lake-fg-subtle text-xs">
              {t('showcase.readerHint')}
            </span>
          </span>
        </span>
      )
  }
}

export default ShowcaseStrip
