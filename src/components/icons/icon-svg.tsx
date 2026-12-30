import type React from 'react'

import { cn } from '@/lib/utils'

export type IconProps = {
  className?: string
  'aria-hidden'?: boolean | 'true' | 'false'
  'aria-label'?: string
}

/** One of our icons or a Lucide one: what a list of icons can hold. */
export type IconComponent = React.ComponentType<IconProps>

type IconSvgProps = IconProps & {
  /** Names the icon in src/styles/icons.css, where its motion is. */
  name: string
  /** The icon's second state, for the few that have one. */
  on?: boolean
  children: React.ReactNode
}

/** The highlighter band: the logo's, on the icon grid. */
const BAND =
  'M4.35 13.35L21.35 12.15Q22.4 12.1 22.2 13.1L21.15 17.7Q20.95 18.55 20.05 18.62L3.05 19.85Q2 19.9 2.2 18.9L3.25 14.25Q3.45 13.4 4.35 13.35Z'

/**
 * The frame every icon shares. Decorative unless it has an `aria-label`. It
 * needs no props to come alive: hovering, focusing or pressing the link or
 * button around it, or that control being the current one, does it in CSS.
 */
export function IconSvg(props: IconSvgProps) {
  const { name, on, className, children } = props
  const label = props['aria-label']
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      data-icon={name}
      data-on={on || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : (props['aria-hidden'] ?? true)}
      focusable="false"
      className={cn('ck-icon', className)}
    >
      <path className="ck-band" d={BAND} />
      {children}
    </svg>
  )
}
