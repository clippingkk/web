import EmptyState from '@annatarhe/lake-ui/empty-state'
import { CalendarX } from 'lucide-react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import Page from '@/components/layout/page'
import { yearlyReportHref } from '@/components/reports/year-switcher'
import WrappedStory from '@/components/wrapped/story'
import TimeZoneSync from '@/components/wrapped/time-zone-sync'
import { STORAGE_TZ_KEY } from '@/constants/storage'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { toHtmlLang } from '@/lib/theme'
import { wrappedHref } from '@/lib/wrapped/href'
import { safeTimeZone } from '@/lib/wrapped/stats'
import { toWrappedView } from '@/lib/wrapped/view'
import { getViewer, requireViewer } from '@/server/data/viewer'
import { prefetchWenquBooks } from '@/server/data/wenqu'
import { loadWrapped } from '@/server/reports/wrapped'
import { resolveMediaUrl } from '@/utils/image'
import { getUserSlug } from '@/utils/profile.utils'

/** The year switcher shows this many years, the newest first. */
const YEARS_SHOWN = 5
const MAX_INT = 2 ** 31 - 1

// Names go through React, which escapes them already.
const raw = { interpolation: { escapeValue: false } } as const

type SearchValue = string | string[] | undefined

type WrappedPageProps = {
  params: Promise<{ year: string }>
  searchParams: Promise<{ uid?: SearchValue }>
}

/**
 * `/report/wrapped/2026` is the signed-in reader's year; `?uid=` names
 * someone else's, built from the highlights the viewer may see.
 */
async function readParams(props: WrappedPageProps) {
  const [{ year: yearParam }, search] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  // A year can start up to 14 hours before it does in UTC.
  const latest = new Date(Date.now() + 14 * 3_600_000).getUTCFullYear()
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : Number.NaN
  if (!(year >= 2000 && year <= latest)) notFound()
  const value = Array.isArray(search.uid) ? search.uid[0] : search.uid
  const uidParam = value?.trim() ?? ''
  if (!uidParam) return { year, uid: null }
  const uid = /^\d+$/.test(uidParam) ? Number(uidParam) : Number.NaN
  if (!(uid > 0 && uid <= MAX_INT)) notFound()
  return { year, uid }
}

/** Shared by generateMetadata and the page within one request. */
const loadView = cache(async (year: number, uid: number | null) => {
  const viewer = uid === null ? await requireViewer() : await getViewer()
  const userId = uid ?? viewer!.id
  const timeZone = safeTimeZone((await cookies()).get(STORAGE_TZ_KEY)?.value)
  const report = await loadWrapped({
    userId,
    viewerId: viewer?.id ?? 0,
    year,
    timeZone,
  })
  if (!report) notFound()
  const wenqu = await prefetchWenquBooks(
    report.stats.books.flatMap((book) => book.doubanId ?? [])
  )
  const view = toWrappedView({
    owner: {
      id: report.user.id,
      name: report.user.name,
      avatar: report.user.avatar,
      slug: getUserSlug(report.user),
    },
    isOwner: viewer?.id === report.user.id,
    stats: report.stats,
    history: report.history,
    passages: report.passages,
    wenqu: wenqu.byId,
  })
  return { view, timeZone }
})

export async function generateMetadata(
  props: WrappedPageProps
): Promise<Metadata> {
  const { year, uid } = await readParams(props)
  const [{ view }, { t, i18n }] = await Promise.all([
    loadView(year, uid),
    getTranslation(undefined, 'report'),
  ])
  const number = new Intl.NumberFormat(toHtmlLang(i18n.language))
  const name = view.owner.name
  return pageMetadata({
    title: t('wrapped.title', { name, year, ...raw }),
    description:
      view.highlights > 0
        ? t('wrapped.meta.description', {
            name,
            year,
            passages: t('wrapped.count.passages', {
              count: view.highlights,
              formatted: number.format(view.highlights),
            }),
            books: t('wrapped.count.books', {
              count: view.booksCount,
              formatted: number.format(view.booksCount),
            }),
            ...raw,
          })
        : t('wrapped.empty.title', { year }),
    path: wrappedHref(year, view.owner.id),
    image: view.owner.avatar ? resolveMediaUrl(view.owner.avatar) : null,
    type: 'article',
  })
}

async function WrappedPage(props: WrappedPageProps) {
  const { year, uid } = await readParams(props)
  const [{ view, timeZone }, { t }] = await Promise.all([
    loadView(year, uid),
    getTranslation(undefined, 'report'),
  ])
  const reportHref = yearlyReportHref(view.owner.id, year)
  const years = view.history
    .map((entry) => entry.year)
    .toSorted((a, b) => b - a)
    .slice(0, YEARS_SHOWN)

  if (view.highlights === 0) {
    return (
      <Page width="reading" className="min-h-dvh justify-center">
        <TimeZoneSync timeZone={timeZone} />
        <EmptyState
          icon={<CalendarX className="size-6" />}
          title={t('wrapped.empty.title', { year })}
          description={t('wrapped.empty.description', {
            name: view.owner.name,
            ...raw,
          })}
        />
        <nav
          aria-label={t('wrapped.controls.years')}
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm"
        >
          {years.map((other) => (
            <Link
              key={other}
              href={wrappedHref(other, view.owner.id)}
              className="text-lake-accent-text focus-visible:ring-lake-ring rounded-sm font-medium tabular-nums outline-none hover:underline focus-visible:ring-2"
            >
              {other}
            </Link>
          ))}
          <Link
            href={reportHref}
            className="text-lake-fg-muted focus-visible:ring-lake-ring rounded-sm outline-none hover:underline focus-visible:ring-2"
          >
            {t('wrapped.controls.fullReport')}
          </Link>
        </nav>
      </Page>
    )
  }

  return (
    <>
      <TimeZoneSync timeZone={timeZone} />
      <WrappedStory view={view} years={years} reportHref={reportHref} />
    </>
  )
}

export default WrappedPage
