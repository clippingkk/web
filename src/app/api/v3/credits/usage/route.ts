import { noStore } from '@/app/api/auth/native/shared'
import { usageHistory } from '@/server/ai/credits'
import { requireUserId } from '@/server/auth'
import { ApiError } from '@/server/errors'
import { options, route } from '@/server/http'

/** What the reader's AI runs cost, newest first, 30 to a page. */
export const GET = route(async (request) => {
  const userId = await requireUserId(request)
  const raw = new URL(request.url).searchParams.get('cursor')
  const cursor = raw ? Number(raw) : undefined
  if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor < 1))
    throw new ApiError('Invalid cursor', 400)
  return noStore(await usageHistory(userId, cursor))
}, 'ai.credits.usage')

export const OPTIONS = options
