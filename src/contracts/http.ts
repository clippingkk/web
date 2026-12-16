export type ApiSuccessResponse<T> = {
  status: number
  msg: string
  data: T
}

export type ApiErrorResponse = {
  status: number
  msg: string
  error: string
  /** Machine-readable reason, e.g. `PREMIUM_REQUIRED` or `ALREADY_PREMIUM`. */
  code?: string
  /** With `CREDITS_EXHAUSTED`: the reader's plan and when their credits refill. */
  plan?: 'free' | 'premium'
  resetsAt?: string | null
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse

export type UploadImageResponse = {
  filePath: string
}

export type CreatePaymentSubscriptionResponse = {
  checkoutUrl: string
}

/** A promotion code redeemed on Stripe's checkout page, as Gate reports it. */
export type CheckoutDiscount = {
  code: string | null
  name: string | null
  percentOff: number | null
  /** Minor units of the checkout's currency. */
  amountOff: number | null
  /** `once`, `repeating` or `forever`; Stripe may add more. */
  duration: string
  durationInMonths: number | null
  /** When the subscription goes back to its regular price. */
  endsAt: string | null
}

/**
 * The receipt fields (`currency` onwards) need a Gate release that reports
 * them; an older one sends only `amount` and `paymentStatus`. Amounts are in
 * minor units.
 */
export type PaymentOrderInfoResponse = {
  premiumActive?: boolean
  uid: number
  amount: number | null
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required'
  currency?: string | null
  amountSubtotal?: number | null
  amountDiscount?: number
  discount?: CheckoutDiscount | null
  currentPeriodEnd?: string | null
}
