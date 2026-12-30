import Button from '@annatarhe/lake-ui/button'
import { HydrationBoundary } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import type React from 'react'

import HighlightsBrowser from '@/components/highlights/highlights-browser'
import { ImportIcon } from '@/components/icons'
import Page from '@/components/layout/page'
import PageHeader from '@/components/layout/page-header'
import { STORAGE_TZ_KEY } from '@/constants/storage'
import { getTranslation } from '@/i18n'
import {
  HIGHLIGHTS_PAGE_SIZE,
  parseHighlightFilters,
  parseHighlightView,
} from '@/lib/highlights'
import { pageMetadata } from '@/lib/metadata'
import { cn } from '@/lib/utils'
import { safeTimeZone } from '@/lib/wrapped/stats'
import { resolvePathUser } from '@/server/data/path-user'
import { getViewer } from '@/server/data/viewer'
import { prefetchWenquBooks } from '@/server/data/wenqu'
import {
  highlightBooks,
  highlightStats,
  listHighlights,
} from '@/server/highlights/list'
import { dashHref, getUserSlug } from '@/utils/profile.utils'

type PageProps = {
  params: Promise<{ userid: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { userid } = await props.params
  const [user, { t }] = await Promise.all([
    resolvePathUser(userid),
    getTranslation(undefined, 'library'),
  ])
  return pageMetadata({
    title: t('highlights.meta.title', { name: user.name }),
    description: t('highlights.meta.description', {
      name: user.name,
      count: user.clippingsCount,
    }),
    path: dashHref(user, 'highlights'),
    // The reader's card: this segment's opengraph-image.
    image: 'file',
    type: 'profile',
    profile: { username: getUserSlug(user) },
    feed: {
      path: `/api/rss/user/${user.id}/clippings`,
      title: t('highlights.meta.title', { name: user.name }),
    },
  })
}

type MetricProps = { label: string; value: string; sub: string; index: number }

function Metric({ label, value, sub, index }: MetricProps) {
  return (
    <div
      className="motion-rise border-lake-line bg-lake-surface rounded-lake-panel flex flex-col gap-0.5 border px-3.5 py-3"
      style={{ '--i': index } as React.CSSProperties}
    >
      <dt className="type-eyebrow">{label}</dt>
      <dd className="font-reading text-lake-fg text-2xl font-semibold tabular-nums">
        {value}
      </dd>
      <dd className="text-lake-fg-muted text-xs">{sub}</dd>
    </div>
  )
}

/** Every highlight of one reader, with search and filters (docs/highlights.md). */
async function HighlightsPage(props: PageProps) {
  const [{ userid }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  const [pathUser, viewer, { t, i18n }, jar] = await Promise.all([
    resolvePathUser(userid),
    getViewer(),
    getTranslation(undefined, 'library'),
    cookies(),
  ])
  const viewerId = viewer?.id ?? 0
  const isOwner = viewerId === pathUser.id
  const timeZone = safeTimeZone(jar.get(STORAGE_TZ_KEY)?.value)
  const filters = parseHighlightFilters(searchParams)
  const view = parseHighlightView(searchParams)

  const [page, books, stats] = await Promise.all([
    listHighlights({
      ownerId: pathUser.id,
      viewerId,
      filters,
      limit: HIGHLIGHTS_PAGE_SIZE,
      offset: 0,
    }),
    highlightBooks(pathUser.id, viewerId),
    highlightStats(pathUser.id, viewerId, timeZone),
  ])
  const prefetched = await prefetchWenquBooks([
    ...new Set([
      ...page.items.map((item) => item.bookId),
      ...(filters.book ? [filters.book] : []),
    ]),
  ])

  const number = (value: number) => value.toLocaleString(i18n.language)
  const metrics = [
    {
      label: t('highlights.metrics.highlights'),
      value: number(stats.total),
      sub: t('highlights.metrics.thisMonth', { count: stats.thisMonth }),
    },
    {
      label: t('highlights.metrics.books'),
      value: number(stats.books),
      sub: t('highlights.metrics.booksThisYear', {
        count: stats.booksThisYear,
      }),
    },
    ...(isOwner
      ? [
          {
            label: t('highlights.metrics.notes'),
            value: number(stats.notes ?? 0),
            sub: t('highlights.metrics.notesSub'),
          },
          {
            label: t('highlights.metrics.private'),
            value: number(stats.private ?? 0),
            sub: t('highlights.metrics.privateSub'),
          },
        ]
      : [
          {
            label: t('highlights.metrics.thisYear'),
            value: number(stats.thisYear),
            sub: t('highlights.metrics.thisYearSub'),
          },
        ]),
  ]

  return (
    <Page width="wide" className="gap-6">
      <PageHeader
        className="border-b-0 pb-0"
        eyebrow={
          isOwner
            ? t('highlights.ownerEyebrow')
            : t('highlights.visitorEyebrow', { name: pathUser.name })
        }
        title={
          isOwner
            ? t('highlights.ownerTitle')
            : t('highlights.visitorTitle', { name: pathUser.name })
        }
        meta={
          <span>
            {t('highlights.summary', {
              highlights: t('highlights.count', { count: stats.total }),
              books: t('highlights.bookTotal', { count: stats.books }),
            })}
          </span>
        }
        actions={
          isOwner ? (
            <Button
              variant="primary"
              size="sm"
              leadingIcon={<ImportIcon className="size-4" />}
              render={<Link href={dashHref(pathUser, 'upload')} />}
            >
              {t('highlights.import')}
            </Button>
          ) : null
        }
      />

      <dl
        aria-label={t('highlights.metrics.label')}
        className={cn(
          'grid grid-cols-2 gap-2.5',
          isOwner ? '@page-lg:grid-cols-4' : '@page-lg:grid-cols-3'
        )}
      >
        {metrics.map((metric, index) => (
          <Metric key={metric.label} index={index} {...metric} />
        ))}
      </dl>

      <HydrationBoundary state={prefetched.state}>
        <HighlightsBrowser
          owner={{
            id: pathUser.id,
            slug: getUserSlug(pathUser),
            name: pathUser.name,
            avatar: pathUser.avatar,
          }}
          isOwner={isOwner}
          initialFilters={filters}
          initialView={view}
          initialPage={page}
          books={books}
          timeZone={timeZone}
          stickyTop={viewer ? 'top-0' : 'top-14'}
        />
      </HydrationBoundary>
    </Page>
  )
}

export default HighlightsPage
