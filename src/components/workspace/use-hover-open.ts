'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Long enough to cross the gap between a trigger and its popover. */
const CLOSE_DELAY = 180

/**
 * Open while the pointer is over the trigger or the popover. Spread `hover`
 * on both; `setOpen` is for clicks and keys.
 */
export function useHoverOpen() {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)

  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  const hover = {
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      cancel()
      setOpen(true)
    },
    onPointerLeave: (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      cancel()
      timer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY)
    },
  }

  return { open, setOpen, hover }
}
