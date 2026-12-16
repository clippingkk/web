import { noStore } from '@/app/api/auth/native/shared'
import { listConversations } from '@/server/ai/chat/conversations'
import { requireUserId } from '@/server/auth'
import { options, route } from '@/server/http'

/** The reader's conversations, the latest first, 30 to a page. */
export const GET = route(async (request) => {
  const userId = await requireUserId(request)
  const cursor = new URL(request.url).searchParams.get('cursor') ?? undefined
  return noStore(await listConversations(userId, cursor))
}, 'ai.conversations.list')

export const OPTIONS = options
