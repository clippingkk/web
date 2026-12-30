'use client'

import Button from '@annatarhe/lake-ui/button'
import EmptyState from '@annatarhe/lake-ui/empty-state'
import Table from '@annatarhe/lake-ui/table'
import { useState } from 'react'

import { CreditsIcon } from '@/components/icons'
import type { ApiSuccessResponse } from '@/contracts/http'
import { useTranslation } from '@/i18n/client'
import type { UsageItem } from '@/server/ai/credits'
import { formatDateTime } from '@/utils/format-date'

type UsagePage = { items: UsageItem[]; nextCursor: string | null }

type CreditUsageListProps = {
  initialItems: UsageItem[]
  initialCursor: string | null
}

/** The reader's settled AI runs, 30 at a time, with "Load more" for the rest. */
export default function CreditUsageList({
  initialItems,
  initialCursor,
}: CreditUsageListProps) {
  const { t, i18n } = useTranslation(undefined, 'settings')
  const [items, setItems] = useState(initialItems)
  const [cursor, setCursor] = useState(initialCursor)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const loadMore = async () => {
    if (!cursor || loading) return
    setLoading(true)
    setFailed(false)
    try {
      const response = await fetch(
        `/api/v3/credits/usage?cursor=${encodeURIComponent(cursor)}`,
        { credentials: 'same-origin' }
      )
      if (!response.ok) throw new Error(`usage: ${response.status}`)
      const { data: page } =
        (await response.json()) as ApiSuccessResponse<UsagePage>
      setItems((current) => [...current, ...page.items])
      setCursor(page.nextCursor)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  if (!items.length) {
    return (
      <EmptyState
        icon={<CreditsIcon className="size-6" />}
        title={t('credits.usage.title')}
        description={t('credits.usage.empty')}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Table
        data={items}
        rowKey={(row) => row.id}
        variant="bordered"
        columns={[
          {
            key: 'at',
            header: t('credits.usage.when'),
            render: (_, row) => (
              <span className="text-lake-fg-muted text-sm whitespace-nowrap">
                {formatDateTime(row.at, i18n.language)}
              </span>
            ),
          },
          {
            key: 'feature',
            header: t('credits.usage.what'),
            render: (_, row) => (
              <span className="flex min-w-0 flex-col">
                <span className="text-lake-fg text-sm font-medium">
                  {t(`credits.usage.features.${row.feature}`)}
                </span>
                {row.feature === 'chat' || row.title ? (
                  <span className="text-lake-fg-muted line-clamp-1 text-sm">
                    {row.title || t('credits.usage.untitled')}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'credits',
            header: t('credits.usage.credits'),
            align: 'right',
            render: (_, row) => (
              <span className="text-lake-fg text-sm tabular-nums">
                {row.credits}
              </span>
            ),
          },
        ]}
      />
      <div className="flex flex-col items-center gap-2 py-2">
        {cursor ? (
          <Button
            variant="ghost"
            size="sm"
            loading={loading}
            onClick={loadMore}
          >
            {t('credits.usage.loadMore')}
          </Button>
        ) : (
          <p className="text-lake-fg-subtle text-sm">
            {t('credits.usage.end')}
          </p>
        )}
        {failed ? (
          <p className="text-lake-danger text-sm" role="alert">
            {t('credits.usage.failed')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
