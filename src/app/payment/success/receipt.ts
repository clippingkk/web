import type { PaymentOrderInfoResponse } from '@/contracts/http'
import { toHtmlLang } from '@/lib/theme'
import { formatDate } from '@/utils/format-date'

/**
 * An amount in a currency's minor units (Stripe's cents), in the reader's
 * language. Zero-decimal currencies such as JPY or KRW come out whole.
 */
export function formatMoney(
  minor: number,
  currency: string,
  language?: string | null
) {
  const formatter = new Intl.NumberFormat(toHtmlLang(language), {
    style: 'currency',
    currency: currency.toUpperCase(),
  })
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2
  return formatter.format(minor / 10 ** digits)
}

export type ReceiptDiscount = {
  code: string | null
  /** "30%" or "$1.00": what comes off each discounted payment. */
  off: { kind: 'percent' | 'amount'; value: string } | null
  duration: 'once' | 'repeating' | 'forever' | 'other'
  months: number | null
  /** Minus sign included, e.g. "−$0.90". */
  amount: string
}

export type Receipt = {
  paid: string
  discount: ReceiptDiscount | null
  next: { date: string; amount: string | null } | null
  /** When a repeating discount ends and the regular price returns. */
  regular: { date: string; amount: string } | null
}

const DURATIONS = new Set(['once', 'repeating', 'forever'])

/**
 * The success page's receipt, from what Gate read back from Stripe's
 * Checkout Session. Null while the checkout hasn't been read, or from a Gate
 * release that reports only the amount.
 */
export function buildReceipt(
  info: PaymentOrderInfoResponse | undefined,
  language?: string | null
): Receipt | null {
  if (!info?.currency || info.amount === null || info.amount === undefined) {
    return null
  }
  const money = (minor: number) =>
    formatMoney(minor, info.currency as string, language)
  const date = (value: string) => formatDate(value, language, 'long')

  const discount = info.discount ?? null
  const discountAmount = info.amountDiscount ?? 0
  let receiptDiscount: ReceiptDiscount | null = null
  if (discount && discountAmount > 0) {
    const off =
      discount.percentOff !== null
        ? { kind: 'percent' as const, value: `${discount.percentOff}` }
        : discount.amountOff !== null
          ? { kind: 'amount' as const, value: money(discount.amountOff) }
          : null
    receiptDiscount = {
      code: discount.code,
      off,
      duration: DURATIONS.has(discount.duration)
        ? (discount.duration as ReceiptDiscount['duration'])
        : 'other',
      months: discount.durationInMonths,
      amount: `−${money(discountAmount)}`,
    }
  }

  // The next payment is discounted while the discount outlasts the period.
  const periodEnd = info.currentPeriodEnd ?? null
  let nextAmount: number | null = info.amountSubtotal ?? info.amount
  if (receiptDiscount && discount) {
    if (discount.duration === 'forever') nextAmount = info.amount
    else if (discount.duration === 'repeating') {
      nextAmount =
        discount.endsAt && periodEnd
          ? Date.parse(discount.endsAt) > Date.parse(periodEnd)
            ? info.amount
            : (info.amountSubtotal ?? null)
          : null
    } else if (discount.duration !== 'once') nextAmount = null
  }

  const regular =
    receiptDiscount &&
    discount?.duration === 'repeating' &&
    discount.endsAt &&
    info.amountSubtotal !== null &&
    info.amountSubtotal !== undefined
      ? { date: date(discount.endsAt), amount: money(info.amountSubtotal) }
      : null

  return {
    paid: money(info.amount),
    discount: receiptDiscount,
    next: periodEnd
      ? {
          date: date(periodEnd),
          amount: nextAmount === null ? null : money(nextAmount),
        }
      : null,
    regular,
  }
}
