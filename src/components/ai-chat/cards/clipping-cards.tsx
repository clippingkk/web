'use client'

import { Download, PencilLine } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'

import { LockIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/client'
import type { ChatClipping, ChatToolOutput } from '@/lib/ai/chat-tools'
import { cn } from '@/lib/utils'

import { useChatActions } from '../chat-actions'
import { localPath } from '../chat-client'
import { downloadShareCard, shortDate } from './card-utils'

const INITIAL = 3

/** One highlight as a card; opens its detail sheet. */
export function ClippingCard({
  clipping,
  className,
  index = 0,
}: {
  clipping: ChatClipping
  className?: string
  index?: number
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const { openClipping } = useChatActions()
  return (
    <button
      type="button"
      onClick={() => openClipping(clipping)}
      className={cn(
        'motion-rise rounded-lake-panel border-lake-line bg-lake-surface hover:border-lake-line-strong hover:bg-lake-surface-raised focus-visible:ring-lake-ring flex min-h-40 flex-col justify-between gap-4 border p-4 text-left transition-colors duration-200 outline-none focus-visible:ring-2',
        className
      )}
      style={{ '--i': index } as React.CSSProperties}
    >
      <span className="font-reading text-lake-fg line-clamp-6 text-[0.9375rem] leading-relaxed">
        {clipping.content}
      </span>
      <span className="text-lake-fg-subtle flex items-center justify-between gap-3 text-xs">
        <span className="flex min-w-0 items-center gap-1.5">
          {!clipping.visible ? (
            <LockIcon
              className="size-3 shrink-0"
              aria-label={t('tools.private')}
            />
          ) : null}
          <span className="truncate">
            {clipping.book.title}
            {clipping.pageAt ? ` · ${clipping.pageAt}` : ''}
          </span>
        </span>
        {clipping.createdAt ? (
          <span className="shrink-0">
            {shortDate(clipping.createdAt, i18n.language)}
          </span>
        ) : null}
      </span>
    </button>
  )
}

/** A search's highlights: three at first, the rest on request. */
export function ClippingList({ items }: { items: readonly ChatClipping[] }) {
  const { t } = useTranslation(undefined, 'chat')
  const [all, setAll] = useState(false)
  if (items.length === 0) return null
  const shown = all ? items : items.slice(0, INITIAL)
  return (
    <div className="flex flex-col gap-2">
      <div className="@page-sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] grid gap-3">
        {shown.map((clipping, i) => (
          <ClippingCard key={clipping.id} clipping={clipping} index={i} />
        ))}
      </div>
      {items.length > INITIAL ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="text-lake-accent-text focus-visible:ring-lake-ring self-start rounded text-[0.8125rem] outline-none hover:underline focus-visible:ring-2"
        >
          {all
            ? t('tools.showFewer')
            : t('tools.showAll', { count: items.length })}
        </button>
      ) : null}
    </div>
  )
}

/** The card make_share_card drew, ready to download or change. */
export function SharePreview({
  output,
}: {
  output: ChatToolOutput<'make_share_card'>
}) {
  const { t } = useTranslation(undefined, 'chat')
  const { openClipping } = useChatActions()
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const src = localPath(output.imageUrl)
  return (
    <div className="motion-rise flex flex-wrap items-end gap-4">
      <div
        className={cn(
          'rounded-lake-panel border-lake-line bg-lake-surface relative aspect-[4/5] w-56 overflow-hidden border',
          !loaded && 'motion-shimmer'
        )}
      >
        <img
          src={src}
          alt={t('cards.shareCardAlt', { title: output.clipping.book.title })}
          onLoad={() => setLoaded(true)}
          className={cn(
            'h-full w-full object-cover transition-opacity duration-300',
            loaded ? 'opacity-100' : 'opacity-0'
          )}
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await downloadShareCard(src, output.clipping.id)
            } finally {
              setBusy(false)
            }
          }}
          className="border-lake-line-strong text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring rounded-lake-control inline-flex h-9 items-center gap-2 border px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 disabled:opacity-60"
        >
          <Download className="size-4" aria-hidden="true" />
          {t('cards.download')}
        </button>
        <button
          type="button"
          onClick={() => openClipping(output.clipping, 'share')}
          className="text-lake-fg-muted hover:text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring rounded-lake-control inline-flex h-9 items-center gap-2 px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-2"
        >
          <PencilLine className="size-4" aria-hidden="true" />
          {t('cards.editCard')}
        </button>
      </div>
    </div>
  )
}
