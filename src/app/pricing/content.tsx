import Badge from '@annatarhe/lake-ui/badge'
import Button from '@annatarhe/lake-ui/button'
import { ArrowDown } from 'lucide-react'
import Link from 'next/link'
import type React from 'react'

import AIExamples from '@/components/ai/ai-example'
import { AskIcon } from '@/components/icons'
import Page from '@/components/layout/page'
import { PageTransition } from '@/components/motion/view-transition'
import AppStoreLink from '@/components/pricing/app-store-link'
import CheckoutButton from '@/components/pricing/checkout-button'
import PlanCard from '@/components/pricing/plan-card'
import { SUPPORT_EMAIL } from '@/constants/config'
import { getTranslation } from '@/i18n'
import { authHref } from '@/lib/auth-href'
import { withLink } from '@/lib/with-link'
import type { BillingProvider } from '@/server/billing/state'
import type { Viewer } from '@/server/data/viewer'
import { dashHref } from '@/utils/profile.utils'

import { FREE_FEATURES, PREMIUM_FEATURES } from './features'

type PricingContentProps = {
  viewer: Viewer | null
  /** Whether Gate has an active `premium` plan to check out. */
  premiumAvailable: boolean
  /** Who bills a Premium reader; null for Free readers and manual grants. */
  provider: BillingProvider | null
}

async function PricingContent({
  viewer,
  premiumAvailable,
  provider,
}: PricingContentProps) {
  const { t } = await getTranslation(undefined, 'pricing')
  const isPremium = viewer?.isPremium ?? false

  const currentBadge = (
    <Badge tone="accent" variant="soft" size="sm">
      {t('badge.current')}
    </Badge>
  )

  const freeAction = viewer ? (
    <Button
      variant="secondary"
      size="lg"
      fullWidth
      render={<Link href={dashHref(viewer, 'home')} />}
    >
      {t('plan.free.open')}
    </Button>
  ) : (
    <Button
      variant="secondary"
      size="lg"
      fullWidth
      render={<Link href={authHref('/pricing')} />}
    >
      {t('plan.free.start')}
    </Button>
  )

  let premiumAction: React.ReactNode
  if (isPremium) {
    premiumAction = (
      <>
        <p className="text-lake-success text-sm">{t('plan.premium.active')}</p>
        {provider === 'apple' ? (
          <>
            <p className="type-meta">{t('plan.premium.appStore')}</p>
            <AppStoreLink label={t('checkout.appStore')} size="lg" fullWidth />
          </>
        ) : provider === 'stripe' ? (
          <CheckoutButton signedIn portal size="lg" fullWidth />
        ) : null}
      </>
    )
  } else if (premiumAvailable) {
    premiumAction = (
      <>
        <CheckoutButton signedIn={!!viewer} size="lg" fullWidth />
        {/* Stripe Checkout has its own code field; coupons live in Stripe. */}
        <p className="type-meta text-center">{t('checkout.promotion')}</p>
      </>
    )
  } else {
    premiumAction = (
      <p className="rounded-lake-control bg-lake-surface-muted text-lake-fg-muted px-4 py-3 text-sm">
        {t('plan.premium.unavailable')}
      </p>
    )
  }

  const aiCallout = (
    <div className="bg-lake-accent-soft rounded-lake-control flex gap-3 p-4">
      <AskIcon
        aria-hidden="true"
        className="text-lake-accent-text mt-0.5 size-4 shrink-0"
      />
      <div className="flex flex-col gap-1">
        <p className="text-lake-fg text-sm font-semibold">
          {t('plan.premium.ai.title')}
        </p>
        <p className="text-lake-fg-muted text-sm leading-relaxed">
          {t('plan.premium.ai.body')}
        </p>
      </div>
    </div>
  )

  return (
    <PageTransition>
      <Page width="default" className="gap-14 md:py-20">
        <header className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
          <a
            href="#ai"
            style={{ '--i': 0 } as React.CSSProperties}
            className="motion-rise border-lake-line bg-lake-surface text-lake-fg-muted hover:text-lake-fg hover:border-lake-line-strong focus-visible:ring-lake-ring inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            <AskIcon
              aria-hidden="true"
              className="text-lake-accent-text size-3.5"
            />
            {t('aiLink')}
            <ArrowDown aria-hidden="true" className="size-3.5" />
          </a>
          <p
            className="type-eyebrow motion-rise"
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {t('eyebrow')}
          </p>
          <h1
            className="type-display text-lake-fg motion-rise"
            style={{ '--i': 2 } as React.CSSProperties}
          >
            {t('title')}
          </h1>
          <p
            className="text-lake-fg-muted motion-rise text-lg leading-relaxed"
            style={{ '--i': 3 } as React.CSSProperties}
          >
            {t('subtitle')}
          </p>
        </header>

        <div
          className="motion-rise grid items-stretch gap-6 md:grid-cols-2"
          style={{ '--i': 4 } as React.CSSProperties}
        >
          <PlanCard
            id="plan-free"
            name={t('plan.free.name')}
            description={t('plan.free.description')}
            price={t('plan.free.price')}
            badge={viewer && !isPremium ? currentBadge : null}
            featuresLabel={t('features.label')}
            features={FREE_FEATURES.map((key) => t(`features.${key}`))}
            action={freeAction}
          />
          <PlanCard
            id="plan-premium"
            emphasis
            name={t('plan.premium.name')}
            description={t('plan.premium.description')}
            price={t('plan.premium.price')}
            badge={
              isPremium ? (
                currentBadge
              ) : (
                <Badge tone="accent" variant="outline" size="sm">
                  {t('badge.recommended')}
                </Badge>
              )
            }
            callout={aiCallout}
            featuresLabel={t('features.alsoIncluded')}
            features={PREMIUM_FEATURES.map((key) => t(`features.${key}`))}
            action={premiumAction}
          />
        </div>

        <section
          id="ai"
          aria-labelledby="pricing-ai"
          className="grid scroll-mt-24 items-start gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          <div className="flex flex-col gap-4 md:sticky md:top-24">
            <p className="type-eyebrow text-lake-accent-text">
              {t('ai.eyebrow')}
            </p>
            <h2 id="pricing-ai" className="type-title text-lake-fg">
              {t('ai.title')}
            </h2>
            <p className="type-body text-lake-fg-muted">{t('ai.body')}</p>
            <p className="type-meta">{t('ai.footnote')}</p>
          </div>
          <AIExamples />
        </section>

        <section
          aria-labelledby="pricing-help"
          className="border-lake-line mx-auto flex max-w-2xl flex-col items-center gap-2 border-t pt-10 text-center"
        >
          <h2 id="pricing-help" className="type-heading text-lake-fg">
            {t('help.title')}
          </h2>
          <p className="type-body text-lake-fg-muted">
            {withLink(t('help.body', { email: SUPPORT_EMAIL }), (label) => (
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-lake-accent-text decoration-lake-accent-text/40 focus-visible:ring-lake-ring rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none hover:decoration-current focus-visible:ring-2"
              >
                {label}
              </a>
            ))}
          </p>
          <p className="type-meta">{t('help.secure')}</p>
        </section>
      </Page>
    </PageTransition>
  )
}

export default PricingContent
