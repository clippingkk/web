import Button, { buttonStyles } from '@annatarhe/lake-ui/button'
import {
  CircleSlash,
  CreditCard,
  ExternalLink,
  LifeBuoy,
  Smartphone,
  TicketPercent,
} from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import type React from 'react'

import { AskIcon } from '@/components/icons'
import Page from '@/components/layout/page'
import { PageTransition } from '@/components/motion/view-transition'
import { APP_STORE_APP_URL } from '@/components/pricing/app-store-link'
import CheckoutButton from '@/components/pricing/checkout-button'
import { SUPPORT_EMAIL } from '@/constants/config'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { withLink } from '@/lib/with-link'
import { isPremiumAvailable } from '@/server/billing/availability'
import { getViewer } from '@/server/data/viewer'
import { dashHref } from '@/utils/profile.utils'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation(undefined, 'payment')
  return pageMetadata({ title: t('canceled.meta.title'), noindex: true })
}

const rise = (index: number) => ({ '--i': index }) as React.CSSProperties

/**
 * Where Stripe sends a reader who backs out of checkout. Stripe is another
 * site, so no view transition carries across the return: the page plays its
 * own entrance instead.
 */
async function CanceledPage() {
  const [viewer, premiumAvailable, { t }] = await Promise.all([
    getViewer(),
    isPremiumAvailable(),
    getTranslation(undefined, 'payment'),
  ])
  const canCheckout = !!viewer && !viewer.isPremium && premiumAvailable

  const problems = [
    { key: 'card', Icon: CreditCard },
    { key: 'code', Icon: TicketPercent },
    { key: 'iphone', Icon: Smartphone },
    { key: 'other', Icon: LifeBuoy },
  ] as const

  return (
    <PageTransition>
      <Page
        width="reading"
        className="flex-1 justify-center gap-10 py-16 md:py-24"
      >
        <header className="flex flex-col items-center gap-4 text-center">
          <span className="bg-lake-surface-muted text-lake-fg-muted motion-pop grid size-14 place-items-center rounded-full">
            <CircleSlash aria-hidden="true" className="size-6" />
          </span>
          <p className="type-eyebrow motion-rise" style={rise(1)}>
            {t('canceled.eyebrow')}
          </p>
          <h1 className="type-display text-lake-fg motion-rise" style={rise(2)}>
            {t('canceled.title')}
          </h1>
          <p
            className="type-body text-lake-fg-muted motion-rise max-w-prose"
            style={rise(3)}
          >
            {t('canceled.description')}
          </p>
          <div
            className="motion-rise flex flex-wrap items-start justify-center gap-2 pt-2"
            style={rise(4)}
          >
            {canCheckout ? (
              <CheckoutButton signedIn label={t('canceled.checkout')} />
            ) : null}
            <Button
              variant={canCheckout ? 'ghost' : 'primary'}
              render={<Link href="/pricing" />}
            >
              {t('canceled.pricing')}
            </Button>
            {canCheckout ? null : viewer ? (
              <Button
                variant="ghost"
                render={<Link href={dashHref(viewer, 'home')} />}
              >
                {t('canceled.library')}
              </Button>
            ) : (
              <Button variant="ghost" render={<Link href="/" />}>
                {t('canceled.home')}
              </Button>
            )}
          </div>
        </header>

        {viewer?.isPremium ? null : (
          <aside
            aria-labelledby="canceled-ai"
            className="bg-lake-accent-soft rounded-lake-panel motion-rise flex gap-4 p-5"
            style={rise(5)}
          >
            <AskIcon
              aria-hidden="true"
              className="text-lake-accent-text mt-0.5 size-5 shrink-0"
            />
            <div className="flex flex-col gap-1.5">
              <h2
                id="canceled-ai"
                className="text-lake-fg text-sm font-semibold"
              >
                {t('canceled.ai.title')}
              </h2>
              <p className="text-lake-fg-muted text-sm leading-relaxed">
                {t('canceled.ai.body')}
              </p>
              <Link
                href="/pricing#ai"
                className="text-lake-accent-text focus-visible:ring-lake-ring w-fit rounded-sm text-sm font-medium outline-none focus-visible:ring-2"
              >
                {t('canceled.ai.link')}
              </Link>
            </div>
          </aside>
        )}

        <section
          aria-labelledby="canceled-help"
          className="motion-rise flex flex-col gap-4"
          style={rise(6)}
        >
          <h2 id="canceled-help" className="type-heading text-lake-fg">
            {t('canceled.help.title')}
          </h2>
          <ul className="border-lake-line divide-lake-line rounded-lake-panel bg-lake-surface flex flex-col divide-y border">
            {problems.map(({ key, Icon }) => (
              <li key={key} className="flex gap-4 p-5">
                <Icon
                  aria-hidden="true"
                  className="text-lake-fg-subtle mt-0.5 size-4 shrink-0"
                />
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-lake-fg text-sm font-semibold">
                    {t(`canceled.help.${key}.title`)}
                  </h3>
                  <p className="text-lake-fg-muted text-sm leading-relaxed">
                    {key === 'other'
                      ? withLink(t('canceled.help.other.body'), (label) => (
                          <a
                            href={`mailto:${SUPPORT_EMAIL}`}
                            className="text-lake-accent-text decoration-lake-accent-text/40 focus-visible:ring-lake-ring rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none hover:decoration-current focus-visible:ring-2"
                          >
                            {label}
                          </a>
                        ))
                      : t(`canceled.help.${key}.body`)}
                  </p>
                  {key === 'iphone' ? (
                    <a
                      href={APP_STORE_APP_URL}
                      target="_blank"
                      rel="noreferrer"
                      className={`${buttonStyles({ variant: 'secondary', size: 'sm' })} mt-1 w-fit`}
                    >
                      {t('canceled.help.iphone.action')}
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </Page>
    </PageTransition>
  )
}

export default CanceledPage
