// @vitest-environment node

import { createHmac } from 'node:crypto'

import { PGlite } from '@electric-sql/pglite'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

vi.hoisted(() => {
  process.env.DATABASE_URL ??= 'postgresql://postgres:admin@localhost:5432/test'
  process.env.REDIS_URL ??= 'redis://localhost:6379'
})
const premium = vi.hoisted(() => ({ endAt: vi.fn() }))
vi.mock('../db', () => ({ getDatabase: vi.fn() }))
vi.mock('../billing/premium', () => ({ premiumEndAt: premium.endAt }))

import {
  addMonths,
  CreditsExhaustedError,
  creditBalance,
  currentPeriod,
  holdCredits,
  refillForPayment,
  releaseHold,
  settleCredits,
  usageHistory,
} from '../ai/credits'
import {
  costMicros,
  creditsForCost,
  MICROS_PER_CREDIT,
  NO_TOKENS,
  tokenCounts,
} from '../ai/pricing'
import {
  applyInvoicePaid,
  invoicePaidSchema,
  receiveGateWebhook,
  verifyWebhookSignature,
} from '../billing/gate-webhooks'
import { getDatabase } from '../db'
import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'
import { resetServerEnvForTests } from '../env'

const pg = new PGlite()
const db = drizzle(pg, { schema })

const DAY = 86_400_000
const MODEL = 'claude-sonnet-5-5'
const now = new Date('2026-12-16T10:00:00Z')
let reader: number

beforeAll(async () => {
  await migratePglite(pg)
  vi.mocked(getDatabase).mockReturnValue({ db } as never)
}, 30000)
beforeEach(async () => {
  await pg.exec(
    'TRUNCATE users, ai_credit_periods, ai_usage, ai_conversations RESTART IDENTITY CASCADE'
  )
  premium.endAt.mockReset()
  premium.endAt.mockResolvedValue(null)
  ;[{ id: reader }] = await db
    .insert(schema.users)
    .values({
      name: 'Reader',
      email: 'reader@example.com',
      pwd: '',
      checked: true,
      gateUserId: 'gate-reader',
    })
    .returning()
})
afterAll(() => pg.close())

const periods = () =>
  db.select().from(schema.aiCreditPeriods).orderBy(schema.aiCreditPeriods.id)

/** Token counts that cost exactly `credits` on Sonnet: output at 10 µ$ each. */
const costing = (credits: number) => ({
  ...NO_TOKENS,
  output: (credits * MICROS_PER_CREDIT) / 10,
})

describe('pricing', () => {
  it('prices each kind of token', () => {
    expect(
      costMicros(MODEL, {
        input: 1000,
        cacheRead: 1000,
        cacheWrite: 1000,
        output: 1000,
      })
    ).toBe(2000 + 100 + 2500 + 10_000)
    expect(() => costMicros('gpt-unknown', NO_TOKENS)).toThrow()
  })

  it('reads uncached input from the SDK usage', () => {
    expect(
      tokenCounts({
        inputTokens: 1200,
        inputTokenDetails: {
          noCacheTokens: 200,
          cacheReadTokens: 900,
          cacheWriteTokens: 100,
        },
        outputTokens: 50,
      } as never)
    ).toEqual({ input: 200, cacheRead: 900, cacheWrite: 100, output: 50 })
  })

  it('shows any charged run as at least one credit', () => {
    expect(creditsForCost(0)).toBe(0)
    expect(creditsForCost(1)).toBe(1)
    expect(creditsForCost(2.4 * MICROS_PER_CREDIT)).toBe(2)
  })
})

describe('periods', () => {
  it('gives a Free reader the calendar month', async () => {
    const period = await currentPeriod(reader, now)
    expect(period).toMatchObject({
      plan: 'free',
      source: 'monthly',
      grantedMicros: 30 * MICROS_PER_CREDIT,
    })
    expect(period.periodEnd).toEqual(new Date('2027-01-01T00:00:00Z'))
    expect((await currentPeriod(reader, now)).id).toBe(period.id)
  })

  it('opens a Premium month on first use, capped at the Premium end', async () => {
    premium.endAt.mockResolvedValue(new Date(now.getTime() + 10 * DAY))
    const period = await currentPeriod(reader, now)
    expect(period).toMatchObject({
      plan: 'premium',
      source: 'first-use',
      grantedMicros: 500 * MICROS_PER_CREDIT,
      periodStart: now,
      periodEnd: new Date(now.getTime() + 10 * DAY),
    })
  })

  it('ends the Free month when the reader becomes Premium', async () => {
    const free = await currentPeriod(reader, now)
    premium.endAt.mockResolvedValue(new Date(now.getTime() + 365 * DAY))
    const later = new Date(now.getTime() + DAY)
    const paid = await currentPeriod(reader, later)
    expect(paid.plan).toBe('premium')
    expect(paid.periodEnd).toEqual(addMonths(later, 1))
    const [closed] = await periods()
    expect(closed).toMatchObject({ id: free.id, periodEnd: later })
  })

  it('anchors a yearly subscriber’s next month to the last one', async () => {
    premium.endAt.mockResolvedValue(new Date(now.getTime() + 365 * DAY))
    const first = await currentPeriod(reader, now)
    const after = new Date(first.periodEnd.getTime() + 3 * DAY)
    const second = await currentPeriod(reader, after)
    expect(second.periodStart).toEqual(first.periodEnd)
    expect(second.periodEnd).toEqual(addMonths(first.periodEnd, 1))
  })

  it('keeps a Free month through a Gate outage, and refuses without one', async () => {
    premium.endAt.mockRejectedValue(new Error('Gate is down'))
    await expect(currentPeriod(reader, now)).rejects.toThrow('Gate is down')
    premium.endAt.mockResolvedValue(null)
    const free = await currentPeriod(reader, now)
    premium.endAt.mockRejectedValue(new Error('Gate is down'))
    expect((await currentPeriod(reader, now)).id).toBe(free.id)
  })
})

describe('holds', () => {
  it('holds, settles the real cost and frees the rest', async () => {
    const hold = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    )
    expect(hold).toMatchObject({
      heldMicros: 25 * MICROS_PER_CREDIT,
      remainingMicros: 30 * MICROS_PER_CREDIT,
    })
    expect((await creditBalance(reader, now)).remaining).toBe(5)
    const settled = await settleCredits(
      hold.usageId,
      { model: MODEL, counts: costing(3), steps: 2, messageId: 'm1' },
      now
    )
    expect(settled).toEqual({
      costMicros: 3 * MICROS_PER_CREDIT,
      credits: 3,
      remaining: 27,
    })
    // Settling again changes nothing.
    await settleCredits(
      hold.usageId,
      { model: MODEL, counts: costing(3), steps: 2 },
      now
    )
    expect(await creditBalance(reader, now)).toMatchObject({
      plan: 'free',
      granted: 30,
      used: 3,
      remaining: 27,
    })
    expect((await usageHistory(reader)).items).toMatchObject([
      { feature: 'chat', credits: 3 },
    ])
  })

  it('refuses with 402 when less than a credit is left', async () => {
    const hold = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    )
    await settleCredits(
      hold.usageId,
      { model: MODEL, counts: costing(30), steps: 1 },
      now
    )
    const error = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    ).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CreditsExhaustedError)
    expect(error).toMatchObject({
      status: 402,
      code: 'CREDITS_EXHAUSTED',
      extra: { plan: 'free', resetsAt: '2027-01-01T00:00:00.000Z' },
    })
  })

  it('frees a hold that never ran, and a stale one on the next hold', async () => {
    const first = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    )
    await releaseHold(first.usageId, now)
    expect((await creditBalance(reader, now)).remaining).toBe(30)
    await holdCredits(reader, { feature: 'chat', model: MODEL }, now)
    const later = new Date(now.getTime() + 11 * 60 * 1000)
    const next = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      later
    )
    expect(next.remainingMicros).toBe(30 * MICROS_PER_CREDIT)
  })
})

describe('refills', () => {
  const payment = (ref: string, start = now) => ({
    userId: reader,
    source: 'stripe' as const,
    ref,
    periodStart: start,
    periodEnd: addMonths(start, 1),
  })

  it('starts a fresh Premium period when a payment arrives', async () => {
    const hold = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    )
    await settleCredits(
      hold.usageId,
      { model: MODEL, counts: costing(29), steps: 1 },
      now
    )
    const later = new Date(now.getTime() + DAY)
    const refill = await refillForPayment(payment('in_1', later), later)
    expect(refill?.outcome).toBe('created')
    expect(refill?.period).toMatchObject({
      plan: 'premium',
      source: 'stripe',
      sourceRef: 'in_1',
      periodStart: later,
    })
    premium.endAt.mockResolvedValue(addMonths(later, 1))
    expect(await creditBalance(reader, later)).toMatchObject({
      plan: 'premium',
      remaining: 500,
    })
    expect(
      (await refillForPayment(payment('in_1', later), later))?.outcome
    ).toBe('existing')
    expect(await periods()).toHaveLength(2)
  })

  it('takes over a Premium month the reader opened just before paying', async () => {
    premium.endAt.mockResolvedValue(addMonths(now, 1))
    const opened = await currentPeriod(reader, now)
    const hold = await holdCredits(
      reader,
      { feature: 'chat', model: MODEL },
      now
    )
    await settleCredits(
      hold.usageId,
      { model: MODEL, counts: costing(4), steps: 1 },
      now
    )
    const refill = await refillForPayment(
      payment('in_2', new Date(now.getTime() - 60_000)),
      new Date(now.getTime() + 60_000)
    )
    expect(refill).toMatchObject({
      outcome: 'adopted',
      period: { id: opened.id, source: 'stripe', sourceRef: 'in_2' },
    })
    expect((await creditBalance(reader, now)).remaining).toBe(496)
  })

  it('ignores a payment whose period is over', async () => {
    expect(
      await refillForPayment(payment('in_old', addMonths(now, -2)), now)
    ).toBeNull()
  })
})

describe('Gate webhooks', () => {
  const secretBytes = Buffer.from('gate-webhook-secret-for-tests')
  const secret = `whsec_${secretBytes.toString('base64')}`
  const sign = (id: string, ts: number, body: string, key = secretBytes) =>
    `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`
  const seconds = Math.floor(Date.now() / 1000)

  it('verifies Standard Webhooks signatures', () => {
    const body = '{"a":1}'
    const headers = { id: 'evt_1', timestamp: String(seconds) }
    expect(
      verifyWebhookSignature(
        secret,
        { ...headers, signature: sign('evt_1', seconds, body) },
        body
      )
    ).toBe(true)
    expect(
      verifyWebhookSignature(
        secret,
        {
          ...headers,
          signature: `v1,bm9wZQ== ${sign('evt_1', seconds, body)}`,
        },
        body
      )
    ).toBe(true)
    expect(
      verifyWebhookSignature(
        secret,
        {
          ...headers,
          signature: sign('evt_1', seconds, body, Buffer.from('other')),
        },
        body
      )
    ).toBe(false)
    expect(
      verifyWebhookSignature(
        secret,
        { ...headers, signature: sign('evt_1', seconds, body) },
        '{"a":2}'
      )
    ).toBe(false)
    const old = seconds - 301
    expect(
      verifyWebhookSignature(
        secret,
        {
          id: 'evt_1',
          timestamp: String(old),
          signature: sign('evt_1', old, body),
        },
        body
      )
    ).toBe(false)
  })

  const event = (data: Record<string, unknown> = {}) => ({
    id: 'evt_paid',
    type: 'billing.invoice.paid',
    createdAt: now.toISOString(),
    projectId: 'proj',
    environmentId: 'env',
    data: {
      subjectId: 'gate-reader',
      planKey: 'premium',
      entitlements: { premium: true },
      stripeInvoiceId: 'in_9',
      stripeSubscriptionId: 'sub_1',
      billingReason: 'subscription_cycle',
      amountPaidMinor: 300,
      currency: 'usd',
      livemode: false,
      paidAt: now.toISOString(),
      periodStart: now.toISOString(),
      periodEnd: addMonths(now, 1).toISOString(),
      ...data,
    },
  })

  it('refills the paying reader once', async () => {
    const parsed = invoicePaidSchema.parse(event())
    expect(await applyInvoicePaid(parsed, now)).toBe('refilled')
    expect(await applyInvoicePaid(parsed, now)).toBe('already-applied')
    const [period] = await periods()
    expect(period).toMatchObject({ userId: reader, sourceRef: 'in_9' })
  })

  it('ignores other plans and unknown subjects', async () => {
    expect(
      await applyInvoicePaid(
        invoicePaidSchema.parse(event({ planKey: 'team', entitlements: {} })),
        now
      )
    ).toBe('ignored-plan')
    expect(
      await applyInvoicePaid(
        invoicePaidSchema.parse(event({ subjectId: 'gate-nobody' })),
        now
      )
    ).toBe('unknown-subject')
    expect(await periods()).toHaveLength(0)
  })

  it('answers 401 to an unsigned request and stores a signed one', async () => {
    process.env.GATE_WEBHOOK_SECRET = secret
    resetServerEnvForTests()
    try {
      const body = JSON.stringify(
        event({
          paidAt: new Date().toISOString(),
          periodStart: new Date().toISOString(),
          periodEnd: addMonths(new Date(), 1).toISOString(),
        })
      )
      const request = (signature: string) =>
        new Request('http://localhost/api/billing/gate/webhooks', {
          method: 'POST',
          body,
          headers: {
            'webhook-id': 'evt_paid',
            'webhook-timestamp': String(seconds),
            'webhook-signature': signature,
          },
        })
      await expect(
        receiveGateWebhook(request('v1,bm9wZQ=='))
      ).rejects.toMatchObject({
        status: 401,
      })
      const response = await receiveGateWebhook(
        request(sign('evt_paid', seconds, body))
      )
      expect(await response.json()).toMatchObject({
        data: { received: true, outcome: 'refilled' },
      })
      const [period] = await db
        .select()
        .from(schema.aiCreditPeriods)
        .where(eq(schema.aiCreditPeriods.sourceRef, 'in_9'))
      expect(period.plan).toBe('premium')
    } finally {
      delete process.env.GATE_WEBHOOK_SECRET
      resetServerEnvForTests()
    }
  })
})
