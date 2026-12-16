import type { LanguageModel } from 'ai'

import { chatModel } from './chat/models'
import {
  holdCredits,
  releaseHold,
  settleCredits,
  type AiFeature,
} from './credits'
import type { AIUseCase } from './generate'
import { NO_TOKENS, type TokenCounts } from './pricing'
import { logCreditsFailure } from './telemetry'

/**
 * Credits for one model call (docs/ai-chat.md). Held before the model starts,
 * settled with what it really used when it ends, however it ends. A stored
 * result replays without coming here, so it is free.
 */

const FEATURES: Record<AIUseCase, AiFeature> = {
  book_summary: 'book-summary',
  passage_note: 'passage-note',
  recommendations: 'recommendations',
  reading_portrait: 'reading-portrait',
  comment_rewrite: 'comment-rewrite',
}

export type Billing = {
  /** The signed-in reader who pays. */
  userId: number
  /** What the usage history shows beside the feature, such as the book. */
  title?: string
}

/** One model call on held credits, and what it has used so far. */
export interface PaidRun {
  /** The model the credits were held for, which is the one that runs. */
  readonly modelId: string
  readonly model: LanguageModel
  counts: TokenCounts
  steps: number
  /** Charges what the run used, or frees the hold when it used nothing. Once; never throws. */
  settle(): Promise<void>
}

function used(counts: TokenCounts) {
  return counts.input + counts.cacheRead + counts.cacheWrite + counts.output > 0
}

/**
 * Holds credits for one model call. Throws before anything is held or run:
 * 503 `AI_UNAVAILABLE` when the model is not configured, 402
 * `CREDITS_EXHAUSTED` when the reader has less than a credit left.
 */
export async function holdRun(
  useCase: AIUseCase,
  { userId, title }: Billing
): Promise<PaidRun> {
  const { id, model } = chatModel()
  const hold = await holdCredits(userId, {
    feature: FEATURES[useCase],
    model: id,
    title: title || undefined,
  })
  let settled: Promise<void> | undefined
  const run: PaidRun = {
    modelId: id,
    model,
    counts: NO_TOKENS,
    steps: 0,
    settle() {
      settled ??= (async () => {
        try {
          if (used(run.counts))
            await settleCredits(hold.usageId, {
              model: id,
              counts: run.counts,
              steps: run.steps,
            })
          else await releaseHold(hold.usageId)
        } catch {
          // The reader keeps the result. The hold frees itself after ten minutes.
          logCreditsFailure(useCase)
        }
      })()
      return settled
    },
  }
  return run
}

/** Runs `work` on held credits and settles them however it ends. */
export async function paidRun<T>(
  useCase: AIUseCase,
  billing: Billing,
  work: (run: PaidRun) => Promise<T>
): Promise<T> {
  const run = await holdRun(useCase, billing)
  try {
    return await work(run)
  } finally {
    await run.settle()
  }
}
