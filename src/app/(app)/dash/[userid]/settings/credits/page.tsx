import Badge from '@annatarhe/lake-ui/badge'
import { buttonStyles } from '@annatarhe/lake-ui/button'
import Progress from '@annatarhe/lake-ui/progress'
import type { Metadata, Route } from 'next'
import Link from 'next/link'

import { AskIcon } from '@/components/icons'
import {
  SettingsCard,
  SettingsSection,
} from '@/components/settings/settings-section'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { cn } from '@/lib/utils'
import { creditBalance, usageHistory } from '@/server/ai/credits'
import { requireViewer } from '@/server/data/viewer'
import { formatDate } from '@/utils/format-date'

import CreditUsageList from './credit-usage-list'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation(undefined, 'settings')
  return pageMetadata({ title: t('credits.title') })
}

export default async function CreditsSettingsPage() {
  const [viewer, { t, i18n }] = await Promise.all([
    requireViewer(),
    getTranslation(undefined, 'settings'),
  ])
  const [balance, usage] = await Promise.all([
    creditBalance(viewer.id),
    usageHistory(viewer.id),
  ])
  const premium = balance.plan === 'premium'
  const resets = formatDate(balance.resetsAt, i18n.language, 'long')
  const plans = [
    {
      key: 'free',
      name: t('credits.plans.free'),
      credits: t('credits.plans.freeCredits'),
      note: t('credits.plans.freeNote'),
    },
    {
      key: 'premium',
      name: t('credits.plans.premium'),
      credits: t('credits.plans.premiumCredits'),
      note: t('credits.plans.premiumNote'),
    },
  ] as const

  return (
    <>
      <SettingsSection
        title={t('credits.title')}
        description={t('credits.description')}
        actions={
          <Link
            href={'/' as Route}
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <AskIcon className="size-4" aria-hidden />
            {t('credits.ask')}
          </Link>
        }
      >
        <SettingsCard className="flex flex-col gap-4 py-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="flex items-baseline gap-2">
              <span className="type-display text-lake-fg tabular-nums">
                {balance.remaining}
              </span>
              <span className="text-lake-fg-muted text-sm">
                {t('credits.remaining', { granted: balance.granted })}
              </span>
            </p>
            <Badge tone={premium ? 'accent' : 'neutral'}>
              {t('credits.plan', {
                plan: premium
                  ? t('credits.plans.premium')
                  : t('credits.plans.free'),
              })}
            </Badge>
          </div>
          <Progress
            value={balance.remaining}
            max={Math.max(1, balance.granted)}
            label={t('credits.title')}
            size="sm"
          />
          <p className="text-lake-fg-muted text-sm">
            {premium
              ? t('credits.renewsOn', {
                  granted: balance.granted,
                  date: resets,
                })
              : t('credits.refillsOn', {
                  granted: balance.granted,
                  date: resets,
                })}
          </p>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t('credits.plans.title')}>
        <div className="@page-sm:grid-cols-2 grid gap-3">
          {plans.map((plan) => {
            const current = plan.key === balance.plan
            return (
              <div
                key={plan.key}
                className={cn(
                  'rounded-lake-panel bg-lake-surface flex flex-col gap-2 border p-5',
                  current ? 'border-lake-accent' : 'border-lake-line'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="type-body text-lake-fg font-medium">
                    {plan.name}
                  </h3>
                  {current ? (
                    <Badge tone="accent">{t('credits.plans.current')}</Badge>
                  ) : null}
                </div>
                <p className="type-title text-lake-fg">{plan.credits}</p>
                <p className="text-lake-fg-muted text-sm">{plan.note}</p>
                {plan.key === 'premium' && !premium ? (
                  <Link
                    href={'/pricing' as Route}
                    className={cn(
                      buttonStyles({ variant: 'primary', size: 'sm' }),
                      'mt-2 self-start'
                    )}
                  >
                    {t('credits.plans.upgrade')}
                  </Link>
                ) : null}
              </div>
            )
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        title={t('credits.usage.title')}
        description={t('credits.usage.description')}
      >
        <CreditUsageList
          initialItems={usage.items}
          initialCursor={usage.nextCursor}
        />
      </SettingsSection>
    </>
  )
}
