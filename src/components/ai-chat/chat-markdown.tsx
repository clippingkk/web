'use client'

import type React from 'react'
import { memo } from 'react'
import { Streamdown } from 'streamdown'

import { cn } from '@/lib/utils'

type Props = React.PropsWithChildren<{ className?: string; href?: string }>

/** The answer's Markdown, set in the reading room's type rather than Streamdown's. */
const components = {
  p: ({ children }: Props) => (
    <p className="my-3 first:mt-0 last:mb-0">{children}</p>
  ),
  strong: ({ children }: Props) => (
    <strong className="text-lake-fg font-semibold">{children}</strong>
  ),
  em: ({ children }: Props) => <em className="italic">{children}</em>,
  a: ({ children, href }: Props) => (
    <a
      href={href}
      className="text-lake-accent-text underline decoration-1 underline-offset-2 hover:decoration-2"
    >
      {children}
    </a>
  ),
  ul: ({ children }: Props) => (
    <ul className="my-3 flex list-disc flex-col gap-1.5 pl-5">{children}</ul>
  ),
  ol: ({ children }: Props) => (
    <ol className="my-3 flex list-decimal flex-col gap-1.5 pl-5">{children}</ol>
  ),
  li: ({ children }: Props) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }: Props) => (
    <blockquote className="border-marker-solid font-reading text-lake-fg my-4 border-l-2 pl-4">
      {children}
    </blockquote>
  ),
  h1: ({ children }: Props) => (
    <h3 className="type-heading text-lake-fg mt-6 mb-2">{children}</h3>
  ),
  h2: ({ children }: Props) => (
    <h3 className="type-heading text-lake-fg mt-6 mb-2">{children}</h3>
  ),
  h3: ({ children }: Props) => (
    <h4 className="text-lake-fg mt-5 mb-2 font-semibold">{children}</h4>
  ),
  hr: () => <hr className="border-lake-line my-6" />,
  code: ({ children, className }: Props) => (
    <code
      className={cn(
        'bg-lake-surface-muted rounded px-1 py-0.5 text-[0.875em]',
        className
      )}
    >
      {children}
    </code>
  ),
}

type ChatMarkdownProps = {
  text: string
  streaming: boolean
}

function ChatMarkdown({ text, streaming }: ChatMarkdownProps) {
  return (
    <div className="text-lake-fg text-base leading-[1.75]">
      <Streamdown
        mode={streaming ? 'streaming' : 'static'}
        isAnimating={streaming}
        parseIncompleteMarkdown
        components={components}
        controls={false}
        linkSafety={{ enabled: false }}
        dir="auto"
        caret={streaming ? 'block' : undefined}
      >
        {text}
      </Streamdown>
    </div>
  )
}

export default memo(ChatMarkdown)
