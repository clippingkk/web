'use client'

import { lazy, Suspense } from 'react'

import type { MarkdownRendererProps } from './markdown-renderer'

const load = () => import('./markdown-renderer')
const MarkdownRenderer = lazy(load)

/**
 * Starts fetching the Markdown renderer ahead of the first answer, e.g. when
 * the reader starts typing a question. Safe to call any number of times.
 */
export function preloadMarkdown() {
  void load()
}

type MarkdownProps = MarkdownRendererProps & { className?: string }

/**
 * Markdown in the reading room's type. The parser is a separate chunk: pages
 * without Markdown on screen never download it, and until it arrives the text
 * shows as written. Server rendering waits for it, so the HTML is complete.
 */
export default function Markdown({ className, ...props }: MarkdownProps) {
  return (
    <div className={className}>
      <Suspense fallback={<p className="whitespace-pre-wrap">{props.text}</p>}>
        <MarkdownRenderer {...props} />
      </Suspense>
    </div>
  )
}
