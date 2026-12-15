import { expect, it } from 'vitest'

import type { PaymentOrderInfoResponse } from '@/contracts/http'

import { buildReceipt, formatMoney } from './receipt'

const base: PaymentOrderInfoResponse = {
  uid: 7,
  amount: 299,
  paymentStatus: 'paid',
  currency: 'usd',
  amountSubtotal: 299,
  amountDiscount: 0,
  discount: null,
  currentPeriodEnd: '2027-01-15T00:00:00.000Z',
}

const coupon = {
  code: 'READER30',
  name: 'Reader 30',
  percentOff: 30,
  amountOff: null,
  duration: 'repeating',
  durationInMonths: 3,
  endsAt: '2027-03-15T00:00:00.000Z',
}

it('formats minor units in the reader language, zero-decimal currencies whole', () => {
  expect(formatMoney(209, 'usd', 'en')).toBe('$2.09')
  expect(formatMoney(1500, 'JPY', 'en')).toBe('¥1,500')
  expect(formatMoney(209, 'usd', 'zh')).toBe('US$2.09')
})

it('shows a full-price checkout with its next payment', () => {
  expect(buildReceipt(base, 'en')).toEqual({
    paid: '$2.99',
    discount: null,
    next: { date: 'January 15, 2027', amount: '$2.99' },
    regular: null,
  })
})

it('keeps the discount on the next payment while it lasts, then names the regular price', () => {
  expect(
    buildReceipt(
      { ...base, amount: 209, amountDiscount: 90, discount: coupon },
      'en'
    )
  ).toEqual({
    paid: '$2.09',
    discount: {
      code: 'READER30',
      off: { kind: 'percent', value: '30' },
      duration: 'repeating',
      months: 3,
      amount: '−$0.90',
    },
    next: { date: 'January 15, 2027', amount: '$2.09' },
    regular: { date: 'March 15, 2027', amount: '$2.99' },
  })
})

it('charges the regular price next after a first-payment discount', () => {
  const receipt = buildReceipt(
    {
      ...base,
      amount: 199,
      amountDiscount: 100,
      discount: {
        ...coupon,
        percentOff: null,
        amountOff: 100,
        duration: 'once',
        durationInMonths: null,
        endsAt: null,
      },
    },
    'en'
  )
  expect(receipt?.discount?.off).toEqual({ kind: 'amount', value: '$1.00' })
  expect(receipt?.next).toEqual({ date: 'January 15, 2027', amount: '$2.99' })
  expect(receipt?.regular).toBeNull()
})

it('leaves the next amount out when it cannot know whether the discount still applies', () => {
  const receipt = buildReceipt(
    {
      ...base,
      amount: 209,
      amountDiscount: 90,
      discount: { ...coupon, endsAt: null },
    },
    'en'
  )
  expect(receipt?.next).toEqual({ date: 'January 15, 2027', amount: null })
})

it('has no receipt for an older Gate that reports only the amount', () => {
  expect(
    buildReceipt({ uid: 7, amount: 299, paymentStatus: 'paid' }, 'en')
  ).toBeNull()
  expect(buildReceipt(undefined, 'en')).toBeNull()
})
