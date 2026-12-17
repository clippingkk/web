'use client'

import { memo } from 'react'

import Markdown from '@/components/markdown/markdown'

type ChatMarkdownProps = {
  text: string
  streaming: boolean
}

function ChatMarkdown({ text, streaming }: ChatMarkdownProps) {
  return (
    <Markdown
      className="text-lake-fg text-base leading-[1.75]"
      text={text}
      streaming={streaming}
    />
  )
}

export default memo(ChatMarkdown)
