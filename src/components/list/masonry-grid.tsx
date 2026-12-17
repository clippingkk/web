'use client'

import type React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

type Columns = { base: number; md?: number; lg?: number; xl?: number }

/**
 * The grid's own width at which each step applies. Measured on the grid, not
 * the window, so it lays out the same in the workspace panel as on its own
 * page: about 280px a column.
 */
const STEPS = { md: 600, lg: 860, xl: 1140 } as const

export function columnCount(columns: Columns, width: number): number {
  if (columns.xl && width >= STEPS.xl) return columns.xl
  if (columns.lg && width >= STEPS.lg) return columns.lg
  if (columns.md && width >= STEPS.md) return columns.md
  return columns.base
}

/**
 * Greedy shortest-column placement in input order. Because every item's
 * column depends only on the items before it, appending a page never moves
 * anything already on screen.
 */
export function distribute<T>(
  items: readonly T[],
  count: number,
  estimate: (item: T) => number
): T[][] {
  const columns: T[][] = Array.from({ length: Math.max(1, count) }, () => [])
  const heights = columns.map(() => 0)
  for (const item of items) {
    let target = 0
    for (let i = 1; i < heights.length; i++) {
      if (heights[i] < heights[target]) target = i
    }
    columns[target].push(item)
    heights[target] += estimate(item)
  }
  return columns
}

type MasonryGridProps<T> = {
  items: readonly T[]
  getKey: (item: T) => React.Key
  renderItem: (item: T) => React.ReactNode
  /** Relative height guess used to balance columns (e.g. text length). */
  estimateHeight: (item: T) => number
  columns?: Columns
  className?: string
}

function MasonryGrid<T>(props: MasonryGridProps<T>) {
  const {
    items,
    getKey,
    renderItem,
    estimateHeight,
    columns = { base: 1, md: 2, xl: 3 },
    className,
  } = props
  // The server renders a single column; the client widens once measured.
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width)
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const count = width > 0 ? columnCount(columns, width) : 1
  const lanes = distribute(items, count, estimateHeight)

  return (
    <div
      ref={ref}
      className={cn('grid items-start gap-4 @page-md:gap-5', className)}
      style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
    >
      {lanes.map((lane, index) => (
        <div key={index} className="@page-md:gap-5 flex min-w-0 flex-col gap-4">
          {lane.map((item) => (
            <div key={getKey(item)}>{renderItem(item)}</div>
          ))}
        </div>
      ))}
    </div>
  )
}

export default MasonryGrid
