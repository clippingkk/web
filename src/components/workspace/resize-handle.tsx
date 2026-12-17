'use client'

import { useRef } from 'react'

import { cn } from '@/lib/utils'

type ResizeHandleProps = {
  label: string
  value: number
  min: number
  max: number
  /** The column grows when the pointer moves this way. */
  grows: 'right' | 'left'
  onChange: (value: number) => void
  /** The drag ended: time to save. */
  onCommit: () => void
  /** Double click or Enter. */
  onToggle?: () => void
  className?: string
}

const STEP = 16

/**
 * The line between two columns. Drag it, or focus it and use the arrow keys
 * (Shift for bigger steps); a double click folds the column.
 */
function ResizeHandle({
  label,
  value,
  min,
  max,
  grows,
  onChange,
  onCommit,
  onToggle,
  className,
}: ResizeHandleProps) {
  const start = useRef<{ x: number; value: number } | null>(null)
  const sign = grows === 'right' ? 1 : -1

  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a focusable window splitter has no native element
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a separator with a value is a focusable widget (WAI-ARIA window splitter)
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        start.current = { x: event.clientX, value }
        document.documentElement.dataset.resizing = 'true'
      }}
      onPointerMove={(event) => {
        if (!start.current) return
        const next =
          start.current.value + sign * (event.clientX - start.current.x)
        onChange(Math.min(max, Math.max(min, next)))
      }}
      onPointerUp={(event) => {
        if (!start.current) return
        start.current = null
        event.currentTarget.releasePointerCapture(event.pointerId)
        delete document.documentElement.dataset.resizing
        onCommit()
      }}
      onPointerCancel={() => {
        start.current = null
        delete document.documentElement.dataset.resizing
      }}
      onDoubleClick={onToggle}
      onKeyDown={(event) => {
        const step = event.shiftKey ? STEP * 4 : STEP
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          const towards = event.key === 'ArrowRight' ? 1 : -1
          onChange(Math.min(max, Math.max(min, value + towards * sign * step)))
          onCommit()
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          onChange(event.key === 'Home' ? min : max)
          onCommit()
        } else if (event.key === 'Enter' && onToggle) {
          event.preventDefault()
          onToggle()
        }
      }}
      className={cn(
        'group focus-visible:ring-lake-ring relative z-10 w-px shrink-0 cursor-col-resize touch-none outline-none select-none focus-visible:ring-2',
        className
      )}
    >
      {/* a wider target than the line itself */}
      <span className="absolute inset-y-0 -right-1.5 -left-1.5" />
      <span className="bg-lake-line group-hover:bg-lake-accent-text group-active:bg-lake-accent-text group-focus-visible:bg-lake-accent-text absolute inset-y-0 left-0 w-px transition-colors duration-150" />
    </div>
  )
}

export default ResizeHandle
