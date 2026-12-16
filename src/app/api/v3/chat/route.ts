import { handleChat } from '@/server/ai/chat/run'
import { options, route } from '@/server/http'

/** The AI chat (docs/ai-chat.md): a UI message stream, or a JSON error before it starts. */
export const POST = route(handleChat, 'ai.chat')

export const OPTIONS = options
