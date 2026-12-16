import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic'

import type { BuiltPrompt } from './prompts'

/**
 * How every book summary, passage note, recommendation list, reading portrait
 * and comment rewrite calls the model. `pnpm ai:eval` imports this file too,
 * so an eval runs exactly what readers get. Type imports only: the eval script
 * runs it under Node's type stripping, without the `@/` aliases.
 */

export const GENERATION_TIMEOUT_MS = 120_000
/** Covers thinking and the reply. A truncated reply is invalid JSON and fails the run. */
export const MAX_OUTPUT_TOKENS = 8_000
/** One retry for a rate limit or an overloaded API; a paid run never loops. */
export const MAX_RETRIES = 1

export const anthropicOptions = {
  // Anthropic's own JSON schema output. A forced JSON tool is refused by Sonnet 5.5.
  structuredOutputMode: 'outputFormat',
  // Adaptive thinking stays on; low effort keeps it short. Its text is never sent on.
  effort: 'low',
  // A refusal is retried on the model Anthropic picks for its category.
  fallbacks: 'default',
  // No prompt caching: a one-shot result is read back only by a Regenerate
  // within minutes, so writing the cache would mostly cost more (chat caches).
} satisfies AnthropicLanguageModelOptions

/** The instructions as system messages, then the reader's data as the one user message. */
export function modelInput({ system, data }: BuiltPrompt) {
  return {
    instructions: system.map((content) => ({
      role: 'system' as const,
      content,
    })),
    prompt: JSON.stringify(data),
  }
}
