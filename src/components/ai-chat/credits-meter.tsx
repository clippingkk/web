'use client'

import Button from '@annatarhe/lake-ui/button'
import { CircleAlert } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'

import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'
import { dashHref } from '@/utils/profile.utils'

import { longDate } from './cards/card-utils'
import type { CreditBalance } from './chat-client'

/** Below this share of the allowance the meter warns. */
export const LOW_SHARE = 0.1

export function isLow(balance: CreditBalance) {
  return (
    balance.remaining > 0 && balance.remaining <= balance.granted * LOW_SHARE
  )
}

/** A ring that empties as credits are spent. */
export function CreditsRing({
  balance,
  size = 16,
}: {
  balance: CreditBalance
  size?: number
}) {
  const share = balance.granted > 0 ? balance.remaining / balance.granted : 0
  const circumference = 2 * Math.PI * 15
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        strokeWidth="5"
        className="stroke-lake-surface-muted"
      />
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${share * circumference} ${circumference}`}
        transform="rotate(-90 18 18)"
        className={cn(
          'transition-[stroke-dasharray] duration-500 ease-[var(--ck-ease-soft)]',
          isLow(balance) ? 'stroke-lake-warning' : 'stroke-lake-accent-text'
        )}
      />
    </svg>
  )
}

/** The composer's compact meter: a ring and what is left. */
export function ComposerCredits({
  balance,
  slug,
}: {
  balance: CreditBalance | undefined
  slug: string
}) {
  const { t } = useTranslation(undefined, 'chat')
  if (!balance) return null
  return (
    <Link
      href={dashHref(slug, 'settings/credits')}
      className={cn(
        'focus-visible:ring-lake-ring hidden items-center gap-1.5 rounded text-xs outline-none hover:underline focus-visible:ring-2 sm:inline-flex',
        isLow(balance) ? 'text-lake-warning' : 'text-lake-fg-muted'
      )}
      title={t('credits.meter', balance)}
    >
      <CreditsRing balance={balance} />
      {t('credits.count', { count: balance.remaining })}
    </Link>
  )
}

/** The sidebar's meter: plan, what is left of what, and when it refills. */
export function SidebarCredits({
  balance,
  slug,
}: {
  balance: CreditBalance | undefined
  slug: string
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  if (!balance) {
    return (
      <div className="bg-lake-surface-muted rounded-lake-panel h-[4.5rem]" />
    )
  }
  const share = balance.granted > 0 ? balance.remaining / balance.granted : 0
  return (
    <Link
      href={dashHref(slug, 'settings/credits')}
      className="border-lake-line hover:border-lake-line-strong focus-visible:ring-lake-ring rounded-lake-panel flex flex-col gap-2 border p-3 transition-colors duration-200 outline-none focus-visible:ring-2"
    >
      <span className="text-lake-fg-muted flex items-baseline justify-between gap-2 text-xs">
        <span>
          <b className="text-lake-fg font-semibold">{balance.remaining}</b>
          {' / '}
          {t('credits.count', { count: balance.granted })}
        </span>
        <span>{t(`credits.plan.${balance.plan}`)}</span>
      </span>
      <span className="bg-lake-surface-muted block h-1 overflow-hidden rounded-full">
        <span
          className={cn(
            'block h-full rounded-full transition-[width] duration-500 ease-[var(--ck-ease-soft)]',
            isLow(balance) ? 'bg-lake-warning' : 'bg-lake-accent-text'
          )}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
      <span className="text-lake-fg-subtle text-[0.6875rem]">
        {balance.plan === 'premium'
          ? t('credits.renewsOn')
          : t('credits.refillsOn', {
              date: longDate(balance.resetsAt, i18n.language),
            })}
      </span>
    </Link>
  )
}

/** In place of sending: why there are no credits, and what happens next. */
export function OutOfCredits({
  plan,
  resetsAt,
}: {
  plan: 'free' | 'premium'
  resetsAt: string | null
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const date = resetsAt ? longDate(resetsAt, i18n.language) : ''
  return (
    <output className="bg-lake-surface-muted rounded-lake-control motion-rise flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-2.5">
        <CircleAlert
          className="text-lake-warning mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-0.5">
          <p className="text-lake-fg text-sm font-medium">
            {plan === 'free'
              ? t('credits.outFreeTitle')
              : t('credits.outPremiumTitle')}
          </p>
          <p className="text-lake-fg-muted text-xs">
            {plan === 'free'
              ? t('credits.outFreeBody', { date })
              : t('credits.outPremiumBody', { date })}
          </p>
        </div>
      </div>
      {plan === 'free' ? (
        <Button
          size="sm"
          variant="primary"
          className="shrink-0"
          render={<Link href={'/pricing' as Route} />}
        >
          {t('credits.seePremium')}
        </Button>
      ) : null}
    </output>
  )
}

/** Above the composer when little is left. */
export function LowCredits({ balance }: { balance: CreditBalance }) {
  const { t } = useTranslation(undefined, 'chat')
  if (!isLow(balance)) return null
  return (
    <p className="text-lake-warning flex items-center gap-1.5 px-1 text-xs">
      <CircleAlert className="size-3.5" aria-hidden="true" />
      {t('credits.low', { count: balance.remaining })}
    </p>
  )
}
