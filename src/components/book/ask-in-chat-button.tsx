'use client'

import Button from '@annatarhe/lake-ui/button'
import { MessageSquareText } from 'lucide-react'

import { bookRef } from '@/components/ai-chat/chat-actions'
import { attachToChat } from '@/components/ai-chat/chat-bridge'

type AskInChatButtonProps = {
  doubanId: string
  title: string
  label: string
}

/** Puts the book into the chat's composer beside the panel. */
function AskInChatButton({ doubanId, title, label }: AskInChatButtonProps) {
  return (
    <Button
      variant="primary"
      size="sm"
      leadingIcon={<MessageSquareText className="size-4" aria-hidden="true" />}
      onClick={() => attachToChat(bookRef({ doubanId, title }))}
    >
      {label}
    </Button>
  )
}

export default AskInChatButton
