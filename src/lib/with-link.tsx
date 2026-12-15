import type React from 'react'

const TAGS = {
  link: /^([\s\S]*)<link>([\s\S]*)<\/link>([\s\S]*)$/,
  mark: /^([\s\S]*)<mark>([\s\S]*)<\/mark>([\s\S]*)$/,
} as const

/**
 * Renders a translated sentence that marks one span as `<link>…</link>` or
 * `<mark>…</mark>`, so each language places it where its grammar wants it.
 * Without the markup the text renders as is.
 */
export function withTag(
  text: string,
  tag: keyof typeof TAGS,
  render: (label: string) => React.ReactNode
): React.ReactNode {
  const match = TAGS[tag].exec(text)
  if (!match) return text
  const [, before, label, after] = match
  return (
    <>
      {before}
      {render(label)}
      {after}
    </>
  )
}

export function withLink(
  text: string,
  renderLink: (label: string) => React.ReactNode
): React.ReactNode {
  return withTag(text, 'link', renderLink)
}
