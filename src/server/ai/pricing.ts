import type { LanguageModelUsage } from 'ai'

/**
 * What a model run costs, in micro-USD. Readers only ever see credits
 * (docs/ai-chat.md): one credit is $0.01 of model cost, 10 000 µ$.
 */
export const MICROS_PER_CREDIT = 10_000

/** Dollars per million tokens, which is micro-USD per token. */
interface ModelPrice {
  input: number
  cacheRead: number
  /** Five-minute cache writes: 1.25 × input. */
  cacheWrite: number
  output: number
}

const PRICES: Record<string, ModelPrice> = {
  'claude-sonnet-5-5': {
    input: 2,
    cacheRead: 0.1,
    cacheWrite: 2.5,
    output: 10,
  },
  'claude-haiku-5-5': {
    input: 0.1,
    cacheRead: 0.01,
    cacheWrite: 0.125,
    output: 0.5,
  },
}

export function modelPrice(model: string): ModelPrice {
  const price = PRICES[model]
  // Failing closed: a model with no price would otherwise run for free.
  if (!price) throw new Error(`No price for AI model ${model}`)
  return price
}

export function isPricedModel(model: string) {
  return model in PRICES
}

export interface TokenCounts {
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
}

/** The usage the AI SDK reports, as the four counts a price applies to. */
export function tokenCounts(
  usage: LanguageModelUsage | undefined
): TokenCounts {
  const cacheRead = usage?.inputTokenDetails?.cacheReadTokens ?? 0
  const cacheWrite = usage?.inputTokenDetails?.cacheWriteTokens ?? 0
  const input =
    usage?.inputTokenDetails?.noCacheTokens ??
    Math.max(0, (usage?.inputTokens ?? 0) - cacheRead - cacheWrite)
  return { input, cacheRead, cacheWrite, output: usage?.outputTokens ?? 0 }
}

export function addCounts(a: TokenCounts, b: TokenCounts): TokenCounts {
  return {
    input: a.input + b.input,
    cacheRead: a.cacheRead + b.cacheRead,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    output: a.output + b.output,
  }
}

export const NO_TOKENS: TokenCounts = {
  input: 0,
  cacheRead: 0,
  cacheWrite: 0,
  output: 0,
}

/** Whole micro-USD, rounded up, so no run is ever undercharged. */
export function costMicros(model: string, counts: TokenCounts) {
  const price = modelPrice(model)
  return Math.ceil(
    counts.input * price.input +
      counts.cacheRead * price.cacheRead +
      counts.cacheWrite * price.cacheWrite +
      counts.output * price.output
  )
}

/** The credits shown for one answer: at least 1 for anything that cost something. */
export function creditsForCost(micros: number) {
  if (micros <= 0) return 0
  return Math.max(1, Math.round(micros / MICROS_PER_CREDIT))
}

/** A balance in whole credits, rounded down and never below 0. */
export function creditsForBalance(micros: number) {
  return Math.max(0, Math.floor(micros / MICROS_PER_CREDIT))
}
