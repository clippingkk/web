import { createHmac, timingSafeEqual } from 'node:crypto'

import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'

import { refillForPayment } from '../ai/credits'
import { getDatabase } from '../db'
import { users } from '../db/schema'
import { getServerEnv } from '../env'
import { ApiError } from '../errors'
import { boundedText, json } from '../http'
import { PREMIUM_PLAN_KEY } from './gate'

/**
 * Gate forwards Stripe's paid invoices as signed webhooks (Standard Webhooks,
 * docs/ai-chat.md). A paid Premium invoice refills the reader's AI credits.
 * Answers 2xx once the refill is stored or the event is not ours; anything
 * else makes Gate retry.
 */

const MAX_BODY_BYTES = 64 * 1024
/** Standard Webhooks' replay window. */
export const TOLERANCE_SECONDS = 5 * 60

/**
 * Checks `webhook-signature` (space-separated `v1,<base64>` entries) against
 * HMAC-SHA256 of `{id}.{timestamp}.{body}` keyed with the secret's bytes.
 */
export function verifyWebhookSignature(
  secret: string,
  headers: { id: string; timestamp: string; signature: string },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000)
) {
  const timestamp = Number(headers.timestamp)
  if (!headers.id || !Number.isInteger(timestamp)) return false
  if (Math.abs(nowSeconds - timestamp) > TOLERANCE_SECONDS) return false
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64')
  if (key.length === 0) return false
  const expected = createHmac('sha256', key)
    .update(`${headers.id}.${headers.timestamp}.${body}`)
    .digest()
  return headers.signature
    .split(' ')
    .map((entry) => entry.split(','))
    .some(([version, value]) => {
      if (version !== 'v1' || !value) return false
      const given = Buffer.from(value, 'base64')
      return (
        given.length === expected.length && timingSafeEqual(given, expected)
      )
    })
}

const isoDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))

export const invoicePaidSchema = z.object({
  id: z.string().min(1),
  type: z.literal('billing.invoice.paid'),
  data: z.object({
    subjectId: z.string().min(1),
    planKey: z.string().nullable(),
    entitlements: z.record(z.string(), z.unknown()).default({}),
    stripeInvoiceId: z.string().min(1).max(128),
    paidAt: isoDate,
    periodStart: isoDate.nullable(),
    periodEnd: isoDate.nullable(),
  }),
})

export type InvoicePaid = z.infer<typeof invoicePaidSchema>

export type InvoiceOutcome =
  | 'refilled'
  | 'already-applied'
  | 'ignored-plan'
  | 'unknown-subject'
  | 'expired'

/** A paid invoice of the Premium plan becomes a refill for its reader. */
export async function applyInvoicePaid(
  event: InvoicePaid,
  now = new Date()
): Promise<InvoiceOutcome> {
  const { data } = event
  const premium =
    data.planKey === PREMIUM_PLAN_KEY || data.entitlements.premium === true
  if (!premium) return 'ignored-plan'
  const user = await getDatabase().db.query.users.findFirst({
    where: and(eq(users.gateUserId, data.subjectId), isNull(users.deletedAt)),
    columns: { id: true },
  })
  if (!user) return 'unknown-subject'
  const periodStart = data.periodStart ?? data.paidAt
  const periodEnd =
    data.periodEnd ?? new Date(periodStart.getTime() + 31 * 24 * 60 * 60 * 1000)
  const refill = await refillForPayment(
    {
      userId: user.id,
      source: 'stripe',
      ref: data.stripeInvoiceId,
      periodStart,
      periodEnd,
    },
    now
  )
  if (!refill) return 'expired'
  return refill.outcome === 'existing' ? 'already-applied' : 'refilled'
}

export async function receiveGateWebhook(request: Request) {
  const secret = getServerEnv().GATE_WEBHOOK_SECRET
  if (!secret) throw new ApiError('Gate webhooks are not configured.', 503)
  const body = await boundedText(request, MAX_BODY_BYTES)
  const valid = verifyWebhookSignature(
    secret,
    {
      id: request.headers.get('webhook-id') ?? '',
      timestamp: request.headers.get('webhook-timestamp') ?? '',
      signature: request.headers.get('webhook-signature') ?? '',
    },
    body
  )
  if (!valid) throw new ApiError('Invalid webhook signature.', 401)

  let event: unknown
  try {
    event = JSON.parse(body)
  } catch {
    return json({ received: true, outcome: 'rejected' })
  }
  if ((event as { type?: unknown }).type !== 'billing.invoice.paid')
    return json({ received: true, outcome: 'ignored' })
  const parsed = invoicePaidSchema.safeParse(event)
  if (!parsed.success) {
    // Signed by Gate but not a shape we read; a retry would not change it.
    console.warn('billing: unreadable billing.invoice.paid event', {
      issues: parsed.error.issues.slice(0, 3),
    })
    return json({ received: true, outcome: 'rejected' })
  }
  const outcome = await applyInvoicePaid(parsed.data)
  if (outcome === 'unknown-subject')
    console.warn('billing: paid invoice for a subject with no reader', {
      eventId: parsed.data.id,
    })
  return json({ received: true, outcome })
}
