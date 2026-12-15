import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import type { Route } from 'next'
import React from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import PaymentSuccessContent, { MAX_ATTEMPTS } from './content'

const mocks = vi.hoisted(() => ({ orderInfo: vi.fn() }))
vi.mock('@/services/payment', () => ({ getPaymentOrderInfo: mocks.orderInfo }))
vi.mock('@/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: {} }),
}))
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
  }: {
    href: string
    children: React.ReactNode
  }) => <a href={href}>{children}</a>,
}))
vi.mock('@annatarhe/lake-ui/button', () => ({
  default: ({
    render,
    children,
    onClick,
  }: {
    render?: React.ReactElement<{ children?: React.ReactNode }>
    children: React.ReactNode
    onClick?: () => void
  }) =>
    render ? (
      React.cloneElement(render, undefined, children)
    ) : (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
}))
vi.mock('@annatarhe/lake-ui/spinner', () => ({ default: () => null }))
vi.mock('@annatarhe/lake-ui/badge', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}))

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false })
  mocks.orderInfo.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function renderContent() {
  const client = new QueryClient()
  return render(
    <QueryClientProvider client={client}>
      <PaymentSuccessContent
        sessionId="cs_test"
        libraryHref={'/dash/annatar/home' as Route}
        subscriptionHref={'/dash/annatar/settings/orders' as Route}
        webhooksHref={'/dash/annatar/settings/webhooks' as Route}
        profileHref={'/dash/annatar/profile' as Route}
      />
    </QueryClientProvider>
  )
}

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const paid = {
  uid: 7,
  amount: 209,
  paymentStatus: 'paid',
  currency: 'usd',
  amountSubtotal: 299,
  amountDiscount: 90,
  discount: {
    code: 'READER30',
    name: 'Reader 30',
    percentOff: 30,
    amountOff: null,
    duration: 'repeating',
    durationInMonths: 3,
    endsAt: '2027-03-15T00:00:00.000Z',
  },
  currentPeriodEnd: '2027-01-15T00:00:00.000Z',
}

it('celebrates once Premium is active and links onwards', async () => {
  mocks.orderInfo
    .mockResolvedValueOnce({ ...paid, premiumActive: false })
    .mockResolvedValue({ ...paid, premiumActive: true })
  renderContent()
  await tick(0)
  expect(screen.getByText('success.confirming.title')).toBeTruthy()
  expect(screen.getByText('success.confirming.steps.premium')).toBeTruthy()

  await tick(3000)
  expect(screen.getByText('success.active.title')).toBeTruthy()
  expect(screen.queryByText('success.confirming.steps.premium')).toBeNull()
  expect(
    screen
      .getAllByText('success.subscription')
      .map((node) => node.closest('a')?.getAttribute('href'))
  ).toContain('/dash/annatar/settings/orders')
  expect(
    screen
      .getByText('success.also.webhooks.action')
      .closest('a')
      ?.getAttribute('href')
  ).toBe('/dash/annatar/settings/webhooks')

  await tick(9000)
  expect(mocks.orderInfo).toHaveBeenCalledTimes(2)
})

it('shows the promotion code Stripe applied on the receipt', async () => {
  mocks.orderInfo.mockResolvedValue({ ...paid, premiumActive: true })
  renderContent()
  await tick(0)
  expect(screen.getByText('READER30')).toBeTruthy()
  expect(screen.getByText('−$0.90')).toBeTruthy()
  expect(screen.getByText('$2.09')).toBeTruthy()
})

it('leaves the receipt out when Gate reports only the amount', async () => {
  mocks.orderInfo.mockResolvedValue({
    uid: 7,
    amount: 299,
    paymentStatus: 'paid',
    premiumActive: true,
  })
  renderContent()
  await tick(0)
  expect(screen.getByText('success.active.title')).toBeTruthy()
  expect(screen.queryByText('success.receipt.title')).toBeNull()
})

it('stops after the attempt limit, failures included, and says so', async () => {
  mocks.orderInfo.mockImplementation(async () => {
    if (mocks.orderInfo.mock.calls.length % 2) throw new Error('not yet')
    return { premiumActive: false }
  })
  renderContent()
  await tick(0)
  for (let i = 0; i < MAX_ATTEMPTS + 5; i++) await tick(3000)

  expect(mocks.orderInfo).toHaveBeenCalledTimes(MAX_ATTEMPTS)
  expect(screen.getByText('success.pending.title')).toBeTruthy()
  expect(
    screen.getByText('success.subscription').closest('a')?.getAttribute('href')
  ).toBe('/dash/annatar/settings/orders')

  // Check again starts another round of checks, and Premium can still arrive.
  mocks.orderInfo.mockResolvedValue({ premiumActive: true })
  await act(async () => {
    screen.getByText('success.pending.checkAgain').click()
  })
  await tick(0)
  expect(mocks.orderInfo).toHaveBeenCalledTimes(MAX_ATTEMPTS + 1)
  expect(screen.getByText('success.active.title')).toBeTruthy()
})
