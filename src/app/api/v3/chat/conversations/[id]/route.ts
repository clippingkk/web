import { z } from 'zod'

import { body, noStore } from '@/app/api/auth/native/shared'
import { MAX_TITLE_LENGTH } from '@/lib/ai/chat'
import {
  deleteConversation,
  getConversation,
  renameConversation,
} from '@/server/ai/chat/conversations'
import { requireUserId } from '@/server/auth'
import { ApiError } from '@/server/errors'
import { options, route } from '@/server/http'

type Context = { params: Promise<{ id: string }> }

async function conversationId(context: unknown) {
  const { id } = await (context as Context).params
  if (!z.uuid().safeParse(id).success)
    throw new ApiError('Conversation not found', 404, 'NOT_FOUND')
  return id
}

const renameSchema = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
})

export const GET = route(async (request, context) => {
  const userId = await requireUserId(request)
  return noStore(await getConversation(userId, await conversationId(context)))
}, 'ai.conversations.get')

export const PATCH = route(async (request, context) => {
  const userId = await requireUserId(request)
  const id = await conversationId(context)
  const { title } = await body(request, renameSchema)
  return noStore(await renameConversation(userId, id, title))
}, 'ai.conversations.rename')

export const DELETE = route(async (request, context) => {
  const userId = await requireUserId(request)
  return noStore(
    await deleteConversation(userId, await conversationId(context))
  )
}, 'ai.conversations.delete')

export const OPTIONS = options
