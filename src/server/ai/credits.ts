import { and, desc, eq, gt, lt, lte, sql } from 'drizzle-orm'

import { premiumEndAt } from '../billing/premium'
import { getDatabase } from '../db'
import {
  aiConversations,
  aiCreditPeriods,
  aiUsage,
  type AiCreditPeriod,
} from '../db/schema'
import { getServerEnv } from '../env'
import { ApiError } from '../errors'
import {
  costMicros,
  creditsForBalance,
  creditsForCost,
  MICROS_PER_CREDIT,
  type TokenCounts,
} from './pricing'

/**
 * A reader's AI credits (docs/ai-chat.md). Each run holds credits before the
 * model starts and settles its real cost when it ends. Periods hold the
 * balance: a calendar month for Free readers, and for Premium the billing
 * period a payment started (Stripe through Gate's webhook, or the App Store).
 */

export type AiFeature =
  | 'chat'
  | 'title'
  | 'book-summary'
  | 'passage-note'
  | 'recommendations'
  /** GraphQL `personalityByAI`; titled with the reader it portrays. */
  | 'reading-portrait'
  /** GraphQL `aiEnhanceComment`; titled with the book, when there is one. */
  | 'comment-rewrite'

export type CreditPlan = 'free' | 'premium'
export type PeriodSource = 'monthly' | 'first-use' | 'stripe' | 'apple'

/** The most one run may hold. A run may still cost more; it is charged in full. */
export const HOLD_CAP_MICROS = 25 * MICROS_PER_CREDIT
/** Below one credit, nothing starts. */
export const MIN_START_MICROS = MICROS_PER_CREDIT
/** A hold this old belongs to a run that died without settling. */
export const STALE_HOLD_MS = 10 * 60 * 1000
/** A payment this close after a first-use Premium period takes it over. */
export const ADOPT_WINDOW_MS = 24 * 60 * 60 * 1000

type Db = ReturnType<typeof getDatabase>['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const db = () => getDatabase().db

export function grantedMicros(plan: CreditPlan) {
  const env = getServerEnv()
  return (
    (plan === 'premium' ? env.AI_CREDITS_PREMIUM : env.AI_CREDITS_FREE) *
    MICROS_PER_CREDIT
  )
}

/** The same day and time `months` later, clamped to the end of a short month, in UTC. */
export function addMonths(date: Date, months: number) {
  const day = date.getUTCDate()
  const target = new Date(date)
  target.setUTCDate(1)
  target.setUTCMonth(target.getUTCMonth() + months)
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target
}

export function nextMonthStart(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
}

const minDate = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b)

export function remainingMicros(period: AiCreditPeriod) {
  return period.grantedMicros - period.usedMicros - period.heldMicros
}

/** One reader's period changes are serialised by a transaction-scoped lock. */
async function lockReader(tx: Tx, userId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(7311, ${userId}::int)`)
}

async function activePeriod(
  executor: Executor,
  userId: number,
  now: Date
): Promise<AiCreditPeriod | undefined> {
  const [period] = await executor
    .select()
    .from(aiCreditPeriods)
    .where(
      and(
        eq(aiCreditPeriods.userId, userId),
        lte(aiCreditPeriods.periodStart, now),
        gt(aiCreditPeriods.periodEnd, now)
      )
    )
    .orderBy(desc(aiCreditPeriods.periodStart), desc(aiCreditPeriods.id))
    .limit(1)
  return period
}

/**
 * The reader's current period, opened if there is none. Asks Gate whether the
 * reader is Premium only when it matters: a current Premium period is used as
 * it is, and a Free one is kept through a Gate outage.
 */
export async function currentPeriod(
  userId: number,
  now = new Date()
): Promise<AiCreditPeriod> {
  const active = await activePeriod(db(), userId, now)
  if (active?.plan === 'premium') return active
  let end: Date | null
  try {
    end = await premiumEndAt(userId)
  } catch (error) {
    if (active) return active
    throw error
  }
  const premiumUntil = end && end.getTime() > now.getTime() ? end : null
  if (active && !premiumUntil) return active
  return openPeriod(userId, premiumUntil, now)
}

async function openPeriod(
  userId: number,
  premiumUntil: Date | null,
  now: Date
): Promise<AiCreditPeriod> {
  return db().transaction(async (tx) => {
    await lockReader(tx, userId)
    const active = await activePeriod(tx, userId, now)
    if (active && (active.plan === 'premium' || !premiumUntil)) return active
    // A Free reader who became Premium without a payment event reaching us yet
    // (an App Store purchase in flight, a grant): their Free month ends now.
    if (active)
      await tx
        .update(aiCreditPeriods)
        .set({ periodEnd: now, updatedAt: now })
        .where(eq(aiCreditPeriods.id, active.id))

    const values = premiumUntil
      ? {
          plan: 'premium' as const,
          source: 'first-use' as const,
          ...(await premiumWindow(tx, userId, premiumUntil, now)),
        }
      : {
          plan: 'free' as const,
          source: 'monthly' as const,
          periodStart: now,
          periodEnd: nextMonthStart(now),
        }
    const [created] = await tx
      .insert(aiCreditPeriods)
      .values({
        userId,
        ...values,
        grantedMicros: grantedMicros(values.plan),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    return created
  })
}

/**
 * A Premium period with no payment behind it (a yearly plan between invoices,
 * a grant): a month from where the last Premium period ended, when that was
 * less than a month ago, so a yearly subscriber's months stay anchored.
 */
async function premiumWindow(
  tx: Tx,
  userId: number,
  premiumUntil: Date,
  now: Date
) {
  const [last] = await tx
    .select()
    .from(aiCreditPeriods)
    .where(
      and(
        eq(aiCreditPeriods.userId, userId),
        eq(aiCreditPeriods.plan, 'premium'),
        lte(aiCreditPeriods.periodEnd, now)
      )
    )
    .orderBy(desc(aiCreditPeriods.periodEnd))
    .limit(1)
  const anchored =
    last && addMonths(last.periodEnd, 1).getTime() > now.getTime()
  const periodStart = anchored ? last.periodEnd : now
  const periodEnd = minDate(addMonths(periodStart, 1), premiumUntil)
  return { periodStart, periodEnd }
}

export interface Payment {
  userId: number
  source: 'stripe' | 'apple'
  /** The Stripe invoice id or the App Store transaction id. */
  ref: string
  periodStart: Date
  periodEnd: Date
}

/**
 * A payment refills the reader's credits at once: their current period ends,
 * unspent credits included, and a Premium one starts. Applied once per
 * payment. A Premium period opened on first use shortly before the payment
 * reached us is taken over instead, so one payment never grants twice.
 */
export type RefillOutcome = 'created' | 'adopted' | 'existing'

export async function refillForPayment(
  payment: Payment,
  now = new Date()
): Promise<{ period: AiCreditPeriod; outcome: RefillOutcome } | null> {
  if (payment.periodEnd.getTime() <= now.getTime()) return null
  return db().transaction(async (tx) => {
    await lockReader(tx, payment.userId)
    const [existing] = await tx
      .select()
      .from(aiCreditPeriods)
      .where(
        and(
          eq(aiCreditPeriods.source, payment.source),
          eq(aiCreditPeriods.sourceRef, payment.ref)
        )
      )
      .limit(1)
    if (existing) return { period: existing, outcome: 'existing' as const }

    const active = await activePeriod(tx, payment.userId, now)
    if (
      active?.plan === 'premium' &&
      active.source === 'first-use' &&
      active.periodStart.getTime() >=
        payment.periodStart.getTime() - ADOPT_WINDOW_MS
    ) {
      const [adopted] = await tx
        .update(aiCreditPeriods)
        .set({
          source: payment.source,
          sourceRef: payment.ref,
          periodEnd: minDate(
            payment.periodEnd,
            addMonths(active.periodStart, 1)
          ),
          grantedMicros: grantedMicros('premium'),
          updatedAt: now,
        })
        .where(eq(aiCreditPeriods.id, active.id))
        .returning()
      return { period: adopted, outcome: 'adopted' as const }
    }

    if (active)
      await tx
        .update(aiCreditPeriods)
        .set({ periodEnd: now, updatedAt: now })
        .where(eq(aiCreditPeriods.id, active.id))
    const [created] = await tx
      .insert(aiCreditPeriods)
      .values({
        userId: payment.userId,
        plan: 'premium',
        source: payment.source,
        sourceRef: payment.ref,
        periodStart: now,
        periodEnd: minDate(payment.periodEnd, addMonths(now, 1)),
        grantedMicros: grantedMicros('premium'),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    return { period: created, outcome: 'created' as const }
  })
}

export class CreditsExhaustedError extends ApiError {
  constructor(
    readonly plan: CreditPlan,
    readonly resetsAt: Date | null
  ) {
    super(
      plan === 'premium'
        ? "You've used this period's credits. They refill when your next period starts."
        : "You've used this month's free credits.",
      402,
      'CREDITS_EXHAUSTED',
      { plan, resetsAt: resetsAt?.toISOString() ?? null }
    )
  }
}

/** Frees the holds of runs that died without settling. */
export async function releaseStaleHolds(userId: number, now = new Date()) {
  const stale = await db()
    .select({ id: aiUsage.id })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.userId, userId),
        eq(aiUsage.status, 'reserved'),
        lt(aiUsage.createdAt, new Date(now.getTime() - STALE_HOLD_MS))
      )
    )
  for (const row of stale) await releaseHold(row.id)
}

export interface Hold {
  usageId: number
  periodId: number
  heldMicros: number
  /** What was left before this hold. */
  remainingMicros: number
  plan: CreditPlan
}

export interface HoldRequest {
  feature: AiFeature
  model: string
  conversationId?: string
  title?: string
  /** Hold less than the usual cap, for runs known to be tiny. */
  capMicros?: number
}

/** Holds credits for one run, or throws 402 when fewer than one credit remains. */
export async function holdCredits(
  userId: number,
  request: HoldRequest,
  now = new Date()
): Promise<Hold> {
  await releaseStaleHolds(userId, now)
  const period = await currentPeriod(userId, now)
  return db().transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(aiCreditPeriods)
      .where(eq(aiCreditPeriods.id, period.id))
      .for('update')
    const left = remainingMicros(locked)
    if (left < MIN_START_MICROS)
      throw new CreditsExhaustedError(
        locked.plan as CreditPlan,
        locked.periodEnd
      )
    const held = Math.min(left, request.capMicros ?? HOLD_CAP_MICROS)
    await tx
      .update(aiCreditPeriods)
      .set({ heldMicros: locked.heldMicros + held, updatedAt: now })
      .where(eq(aiCreditPeriods.id, locked.id))
    const [usage] = await tx
      .insert(aiUsage)
      .values({
        userId,
        periodId: locked.id,
        feature: request.feature,
        conversationId: request.conversationId ?? null,
        title: request.title?.slice(0, 200) ?? null,
        model: request.model,
        reservedMicros: held,
        createdAt: now,
      })
      .returning({ id: aiUsage.id })
    return {
      usageId: usage.id,
      periodId: locked.id,
      heldMicros: held,
      remainingMicros: left,
      plan: locked.plan as CreditPlan,
    }
  })
}

export interface Settlement {
  model: string
  counts: TokenCounts
  steps: number
  messageId?: string
}

export interface Settled {
  costMicros: number
  /** Whole credits shown for this run. */
  credits: number
  /** Whole credits left in the period afterwards. */
  remaining: number
}

/**
 * Charges a run's real cost and frees the rest of its hold. Settling twice
 * charges once. A hold the sweeper already freed is still charged.
 */
export async function settleCredits(
  usageId: number,
  settlement: Settlement,
  now = new Date()
): Promise<Settled> {
  const cost = costMicros(settlement.model, settlement.counts)
  return db().transaction(async (tx) => {
    const [usage] = await tx
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.id, usageId))
      .for('update')
    const [period] = await tx
      .select()
      .from(aiCreditPeriods)
      .where(eq(aiCreditPeriods.id, usage.periodId))
      .for('update')
    if (usage.status === 'settled')
      return {
        costMicros: usage.costMicros,
        credits: creditsForCost(usage.costMicros),
        remaining: creditsForBalance(remainingMicros(period)),
      }
    const stillHeld = usage.status === 'reserved' ? usage.reservedMicros : 0
    const [updated] = await tx
      .update(aiCreditPeriods)
      .set({
        heldMicros: Math.max(0, period.heldMicros - stillHeld),
        usedMicros: period.usedMicros + cost,
        updatedAt: now,
      })
      .where(eq(aiCreditPeriods.id, period.id))
      .returning()
    await tx
      .update(aiUsage)
      .set({
        status: 'settled',
        model: settlement.model,
        inputTokens: settlement.counts.input,
        cacheReadTokens: settlement.counts.cacheRead,
        cacheWriteTokens: settlement.counts.cacheWrite,
        outputTokens: settlement.counts.output,
        steps: settlement.steps,
        costMicros: cost,
        messageId: settlement.messageId ?? usage.messageId,
        settledAt: now,
      })
      .where(eq(aiUsage.id, usageId))
    return {
      costMicros: cost,
      credits: creditsForCost(cost),
      remaining: creditsForBalance(remainingMicros(updated)),
    }
  })
}

/** Frees a hold without charging: the run never produced anything. */
export async function releaseHold(usageId: number, now = new Date()) {
  await db().transaction(async (tx) => {
    const [usage] = await tx
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.id, usageId))
      .for('update')
    if (!usage || usage.status !== 'reserved') return
    const [period] = await tx
      .select()
      .from(aiCreditPeriods)
      .where(eq(aiCreditPeriods.id, usage.periodId))
      .for('update')
    await tx
      .update(aiCreditPeriods)
      .set({
        heldMicros: Math.max(0, period.heldMicros - usage.reservedMicros),
        updatedAt: now,
      })
      .where(eq(aiCreditPeriods.id, period.id))
    await tx
      .update(aiUsage)
      .set({ status: 'released', settledAt: now })
      .where(eq(aiUsage.id, usageId))
  })
}

export interface CreditBalance {
  plan: CreditPlan
  granted: number
  used: number
  remaining: number
  periodStart: string
  resetsAt: string
}

export function balanceOf(period: AiCreditPeriod): CreditBalance {
  const granted = creditsForBalance(period.grantedMicros)
  const remaining = creditsForBalance(remainingMicros(period))
  return {
    plan: period.plan as CreditPlan,
    granted,
    used: Math.max(0, granted - remaining),
    remaining,
    periodStart: period.periodStart.toISOString(),
    resetsAt: period.periodEnd.toISOString(),
  }
}

export async function creditBalance(userId: number, now = new Date()) {
  return balanceOf(await currentPeriod(userId, now))
}

export interface UsageItem {
  id: number
  at: string
  feature: AiFeature
  title: string | null
  credits: number
}

const USAGE_PAGE = 30

/** Settled runs, newest first, paged by id. Title-writing runs fold into their chat. */
export async function usageHistory(userId: number, cursor?: number) {
  const rows = await db()
    .select({
      id: aiUsage.id,
      at: aiUsage.createdAt,
      feature: aiUsage.feature,
      title: aiUsage.title,
      conversationTitle: aiConversations.title,
      costMicros: aiUsage.costMicros,
    })
    .from(aiUsage)
    .leftJoin(aiConversations, eq(aiConversations.id, aiUsage.conversationId))
    .where(
      and(
        eq(aiUsage.userId, userId),
        eq(aiUsage.status, 'settled'),
        sql`${aiUsage.feature} <> 'title'`,
        cursor ? lt(aiUsage.id, cursor) : undefined
      )
    )
    .orderBy(desc(aiUsage.id))
    .limit(USAGE_PAGE + 1)
  const items: UsageItem[] = rows.slice(0, USAGE_PAGE).map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    feature: row.feature as AiFeature,
    title: row.conversationTitle ?? row.title,
    credits: creditsForCost(row.costMicros),
  }))
  return {
    items,
    nextCursor:
      rows.length > USAGE_PAGE ? String(items.at(-1)?.id ?? '') : null,
  }
}
