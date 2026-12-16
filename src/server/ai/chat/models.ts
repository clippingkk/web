import { createAnthropic } from '@ai-sdk/anthropic'

import { getServerEnv } from '../../env'
import { ApiError } from '../../errors'
import { isPricedModel } from '../pricing'

/**
 * Auto is `AI_CHAT_MODEL` (Claude Sonnet 5.5 by default) and conversation
 * titles are `AI_TITLE_MODEL`. Throws 503 before anything is held when the
 * server cannot run them.
 */

function provider() {
  const { ANTHROPIC_API_KEY: apiKey } = getServerEnv()
  if (!apiKey)
    throw new ApiError(
      'AI is not configured. Please try again later.',
      503,
      'AI_UNAVAILABLE'
    )
  return createAnthropic({ apiKey })
}

function priced(id: string) {
  if (!isPricedModel(id))
    throw new ApiError(
      'The configured AI model has no price.',
      503,
      'AI_UNAVAILABLE'
    )
  return id
}

export function chatModel() {
  const id = priced(getServerEnv().AI_CHAT_MODEL)
  return { id, model: provider()(id) }
}

export function titleModel() {
  const id = priced(getServerEnv().AI_TITLE_MODEL)
  return { id, model: provider()(id) }
}
