import { and, eq, isNull, or } from 'drizzle-orm'

import { isPremium } from '../billing/premium'
import { getDatabase } from '../db'
import { clippings, users } from '../db/schema'
import { ApiError, assertFound } from '../errors'

/**
 * AI features need a signed-in reader, whose AI credits pay for each model
 * call (docs/ai-chat.md). A deleted account cannot use them.
 */
export async function requireReader(userId: number) {
  if (!userId)
    throw new ApiError('Sign in to use AI features.', 401, 'UNAUTHORIZED')
  const user = await getDatabase().db.query.users.findFirst({
    where: and(eq(users.id, userId), isNull(users.deletedAt)),
    columns: { id: true },
  })
  if (!user)
    throw new ApiError('Sign in to use AI features.', 401, 'UNAUTHORIZED')
}

/** Webhooks are still a Premium feature. */
export async function requirePremium(userId: number) {
  await requireReader(userId)
  if (!(await isPremium(userId))) {
    throw new ApiError(
      'An active Premium subscription is required. Visit Pricing to upgrade.',
      403,
      'PREMIUM_REQUIRED'
    )
  }
}

export async function aiClipping(id: number, userId: number) {
  return assertFound(
    await getDatabase().db.query.clippings.findFirst({
      where: and(
        eq(clippings.id, id),
        isNull(clippings.deletedAt),
        or(eq(clippings.visible, true), eq(clippings.createdBy, userId))
      ),
    }),
    'clipping not found'
  )
}
