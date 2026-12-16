import { noStore } from '@/app/api/auth/native/shared'
import { creditBalance } from '@/server/ai/credits'
import { requireUserId } from '@/server/auth'
import { options, route } from '@/server/http'

/** The reader's AI credits for the current period (docs/ai-chat.md). */
export const GET = route(async (request) => {
  const userId = await requireUserId(request)
  return noStore(await creditBalance(userId))
}, 'ai.credits.balance')

export const OPTIONS = options
