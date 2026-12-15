'use client'

import Button from '@annatarhe/lake-ui/button'
import Spinner from '@annatarhe/lake-ui/spinner'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, Clock, Rss, Webhook } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import type React from 'react'
import { useDeferredValue, useState } from 'react'

import { AIExampleCard } from '@/components/ai/ai-example'
import { ViewTransition } from '@/components/motion/view-transition'
import { SUPPORT_EMAIL } from '@/constants/config'
import { useTranslation } from '@/i18n/client'
import { withLink, withTag } from '@/lib/with-link'
import { getPaymentOrderInfo } from '@/services/payment'

import { buildReceipt, type Receipt } from './receipt'

const POLL_INTERVAL_MS = 3000
/** About a minute of checking before the page stops and says so. */
export const MAX_ATTEMPTS = 20

type PaymentSuccessContentProps = {
  sessionId: string
  libraryHref: Route
  subscriptionHref: Route
  webhooksHref: Route
  profileHref: Route
}

type Phase = 'confirming' | 'pending' | 'active'

const rise = (index: number) => ({ '--i': index }) as React.CSSProperties

const panel = 'bg-lake-surface border-lake-line rounded-lake-panel border'

function SupportLink({ label }: { label: string }) {
  return (
    <a
      href={`mailto:${SUPPORT_EMAIL}`}
      className="text-lake-accent-text decoration-lake-accent-text/40 focus-visible:ring-lake-ring rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none hover:decoration-current focus-visible:ring-2"
    >
      {label}
    </a>
  )
}

/** The check in a circle that replaces the spinner when Premium turns on. */
function Seal() {
  return (
    <span className="bg-lake-success/15 text-lake-success motion-pop grid size-14 place-items-center rounded-full">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-7"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          pathLength={1}
          className="motion-draw"
          style={rise(3)}
        />
      </svg>
    </span>
  )
}

function ReceiptPanel({
  receipt,
  subscriptionHref,
}: {
  receipt: Receipt
  subscriptionHref: Route
}) {
  const { t } = useTranslation(undefined, 'payment')
  const { discount } = receipt
  const off = discount?.off
    ? t(`success.receipt.off.${discount.off.kind}`, {
        value: discount.off.value,
      })
    : ''
  const terms = discount
    ? discount.duration === 'repeating' && discount.months
      ? t('success.receipt.duration.repeating', { off, count: discount.months })
      : t(
          `success.receipt.duration.${discount.duration === 'repeating' ? 'other' : discount.duration}`,
          { off }
        )
    : ''
  const row = 'flex items-baseline justify-between gap-4 py-3'
  return (
    <section
      aria-labelledby="receipt-title"
      className={`${panel} motion-rise flex flex-col p-6`}
      style={rise(5)}
    >
      <h2 id="receipt-title" className="type-heading text-lake-fg mb-2">
        {t('success.receipt.title')}
      </h2>
      <dl className="divide-lake-line flex flex-col divide-y text-sm">
        <div className={row}>
          <dt className="text-lake-fg-muted">{t('success.receipt.plan')}</dt>
          <dd className="text-lake-fg">{t('success.receipt.planName')}</dd>
        </div>
        {discount ? (
          <div className={row}>
            <dt className="text-lake-fg-muted flex flex-col gap-1">
              {t('success.receipt.promotion')}
              <span className="flex flex-wrap items-center gap-2">
                {discount.code ? (
                  <code className="bg-lake-accent-soft text-lake-accent-text rounded-lake-control px-2 py-0.5 font-mono text-xs tracking-wider">
                    {discount.code}
                  </code>
                ) : null}
                {off ? <span className="type-meta">{terms}</span> : null}
              </span>
            </dt>
            <dd className="text-lake-success tabular-nums">
              {discount.amount}
            </dd>
          </div>
        ) : null}
        <div className={row}>
          <dt className="text-lake-fg font-medium">
            {t('success.receipt.paid')}
          </dt>
          <dd className="text-lake-fg font-medium tabular-nums">
            {receipt.paid}
          </dd>
        </div>
        {receipt.next ? (
          <div className={row}>
            <dt className="text-lake-fg-muted">{t('success.receipt.next')}</dt>
            <dd className="text-lake-fg text-right tabular-nums">
              {receipt.next.amount
                ? t('success.receipt.nextValue', {
                    amount: receipt.next.amount,
                    date: receipt.next.date,
                  })
                : receipt.next.date}
            </dd>
          </div>
        ) : null}
      </dl>
      {receipt.regular ? (
        <p className="type-meta mt-2">
          {t('success.receipt.regularFrom', receipt.regular)}
        </p>
      ) : null}
      <div className="border-lake-line mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="type-meta">{t('success.receipt.email')}</p>
        <Button
          size="sm"
          variant="ghost"
          render={<Link href={subscriptionHref} />}
        >
          {t('success.subscription')}
        </Button>
      </div>
    </section>
  )
}

function PaymentSuccessContent(props: PaymentSuccessContentProps) {
  const {
    sessionId,
    libraryHref,
    subscriptionHref,
    webhooksHref,
    profileHref,
  } = props
  const { t, i18n } = useTranslation(undefined, 'payment')
  const [attempts, setAttempts] = useState(0)
  const exhausted = attempts >= MAX_ATTEMPTS

  const { data } = useQuery({
    queryKey: ['payment', 'result', sessionId],
    queryFn: async () => {
      try {
        return await getPaymentOrderInfo(sessionId)
      } finally {
        setAttempts((n) => n + 1)
      }
    },
    // A failed check is just another attempt; the interval tries again.
    retry: false,
    staleTime: 0,
    gcTime: 0,
    enabled: !exhausted,
    refetchInterval: (query) =>
      query.state.data?.premiumActive ? false : POLL_INTERVAL_MS,
    // Readers switch tabs while Stripe finishes; the attempt limit bounds it.
    refetchIntervalInBackground: true,
  })

  const live: Phase =
    data?.premiumActive === true
      ? 'active'
      : exhausted
        ? 'pending'
        : 'confirming'
  // Rendered as a Transition, so confirming → active runs as one view
  // transition: the spinner morphs into the seal (`ck-seal`), the heading
  // into its new words (`ck-title`).
  const phase = useDeferredValue(live)
  const receipt = buildReceipt(data, i18n?.language)

  let icon: React.ReactNode
  let title: React.ReactNode
  let description: string
  if (phase === 'active') {
    icon = <Seal />
    title = withTag(t('success.active.title'), 'mark', (word) => (
      <mark className="marker-sweep" style={rise(6)}>
        {word}
      </mark>
    ))
    description = t('success.active.description')
  } else if (phase === 'pending') {
    icon = (
      <span className="bg-lake-surface-muted text-lake-fg-muted grid size-14 place-items-center rounded-full">
        <Clock aria-hidden="true" className="size-6" />
      </span>
    )
    title = t('success.pending.title')
    description = t('success.pending.description')
  } else {
    icon = (
      <span className="bg-lake-surface-muted grid size-14 place-items-center rounded-full">
        <Spinner size="md" />
      </span>
    )
    title = t('success.confirming.title')
    description = t('success.confirming.description')
  }

  const steps = [
    { key: 'paid', state: 'done' },
    { key: 'premium', state: 'working' },
    { key: 'receipt', state: 'waiting' },
  ] as const

  return (
    <div className="flex flex-col gap-8">
      <header
        aria-live="polite"
        className="flex flex-col items-center gap-4 text-center"
      >
        <ViewTransition name="ck-seal">
          <div>{icon}</div>
        </ViewTransition>
        <p className="type-eyebrow">{t('success.eyebrow')}</p>
        <ViewTransition name="ck-title">
          <h1 className="type-display text-lake-fg">{title}</h1>
        </ViewTransition>
        <p className="type-body text-lake-fg-muted max-w-prose">
          {description}
        </p>
      </header>

      {phase === 'confirming' ? (
        <ol
          className={`${panel} mx-auto flex w-full max-w-sm flex-col gap-3 p-5 text-sm`}
        >
          {steps.map((step) => (
            <li key={step.key} className="flex items-center gap-3">
              {step.state === 'done' ? (
                <CheckCircle2
                  aria-hidden="true"
                  className="text-lake-success size-4"
                />
              ) : step.state === 'working' ? (
                <Spinner size="xs" />
              ) : (
                <Circle
                  aria-hidden="true"
                  className="text-lake-fg-subtle size-4"
                />
              )}
              <span
                className={
                  step.state === 'waiting'
                    ? 'text-lake-fg-subtle'
                    : 'text-lake-fg'
                }
              >
                {t(`success.confirming.steps.${step.key}`)}
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      {phase === 'pending' ? (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => setAttempts(0)}>
              {t('success.pending.checkAgain')}
            </Button>
            <Button variant="ghost" render={<Link href={subscriptionHref} />}>
              {t('success.subscription')}
            </Button>
          </div>
          <p className="type-meta">
            {withLink(t('success.pending.help'), (label) => (
              <SupportLink label={label} />
            ))}
          </p>
        </div>
      ) : null}

      {phase === 'active' ? (
        <>
          <section
            aria-labelledby="success-ai"
            className={`${panel} motion-rise flex flex-col gap-4 p-6`}
            style={rise(4)}
          >
            <div className="flex flex-col gap-1.5">
              <p className="type-eyebrow text-lake-accent-text">
                {t('success.ai.eyebrow')}
              </p>
              <h2 id="success-ai" className="type-heading text-lake-fg">
                {t('success.ai.title')}
              </h2>
              <p className="type-body text-lake-fg-muted">
                {t('success.ai.body')}
              </p>
            </div>
            <AIExampleCard example="summary" label={t('success.ai.example')} />
            <div>
              <Button variant="primary" render={<Link href={libraryHref} />}>
                {t('success.ai.action')}
              </Button>
            </div>
          </section>

          {receipt ? (
            <ReceiptPanel
              receipt={receipt}
              subscriptionHref={subscriptionHref}
            />
          ) : null}

          <section
            aria-labelledby="success-also"
            className="motion-rise flex flex-col gap-3"
            style={rise(6)}
          >
            <h2 id="success-also" className="type-eyebrow">
              {t('success.also.title')}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { key: 'webhooks', href: webhooksHref, Icon: Webhook },
                  { key: 'feed', href: profileHref, Icon: Rss },
                ] as const
              ).map(({ key, href, Icon }) => (
                <li key={key} className={`${panel} flex flex-col gap-2 p-5`}>
                  <Icon
                    aria-hidden="true"
                    className="text-lake-accent-text size-4"
                  />
                  <p className="text-lake-fg text-sm font-semibold">
                    {t(`success.also.${key}.title`)}
                  </p>
                  <p className="text-lake-fg-muted flex-1 text-sm leading-relaxed">
                    {t(`success.also.${key}.body`)}
                  </p>
                  <Link
                    href={href}
                    className="text-lake-accent-text focus-visible:ring-lake-ring w-fit rounded-sm text-sm font-medium outline-none focus-visible:ring-2"
                  >
                    {t(`success.also.${key}.action`)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <div
            className="motion-rise flex flex-col items-center gap-4"
            style={rise(7)}
          >
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" render={<Link href={libraryHref} />}>
                {t('success.library')}
              </Button>
              {/* The receipt carries its own; without one, offer it here. */}
              {receipt ? null : (
                <Button
                  variant="ghost"
                  render={<Link href={subscriptionHref} />}
                >
                  {t('success.subscription')}
                </Button>
              )}
            </div>
            <p className="type-meta">
              {withLink(t('success.help'), (label) => (
                <SupportLink label={label} />
              ))}
            </p>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default PaymentSuccessContent
