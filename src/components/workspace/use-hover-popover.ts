'use client'

import {
  autoUpdate,
  flip,
  offset,
  type Placement,
  safePolygon,
  shift,
  useDismiss,
  useFloating,
  useHover,
  useInteractions,
} from '@floating-ui/react'
import { useCallback, useState } from 'react'

import { anchorOrigin, originOf } from '@/lib/floating'

/**
 * A popover that opens while the mouse is over its trigger or over it, and
 * closes on Escape, a press elsewhere or focus leaving both. It is portalled
 * (`FloatingPortal`), so a column that clips its overflow, such as the
 * menu's rail, can't cut it off, and it grows from the trigger.
 * `setOpen` is for clicks and keys.
 */
export function useHoverPopover(placement: Placement) {
  const [open, setOpen] = useState(false)
  const { refs, floatingStyles, context, middlewareData, isPositioned } =
    useFloating({
      open,
      onOpenChange: setOpen,
      placement,
      // top/left, so the pop-in animation's scale can't replace the position
      transform: false,
      whileElementsMounted: autoUpdate,
      middleware: [
        offset(8),
        flip({ padding: 8 }),
        shift({ padding: 8 }),
        anchorOrigin(),
      ],
    })
  const hover = useHover(context, {
    mouseOnly: true,
    // only entering opens it, so a press that closed it stays closed
    move: false,
    // crossing the gap to the popover keeps it open
    handleClose: safePolygon({ buffer: 2 }),
  })
  const dismiss = useDismiss(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    dismiss,
  ])

  /** Spread on the trigger's wrapper and on the popover. */
  const onBlur = useCallback(
    (event: React.FocusEvent) => {
      const next = event.relatedTarget as Node | null
      if (
        refs.domReference.current?.contains(next) ||
        refs.floating.current?.contains(next)
      ) {
        return
      }
      setOpen(false)
    },
    [refs]
  )

  return {
    open,
    setOpen,
    onBlur,
    setReference: refs.setReference,
    setFloating: refs.setFloating,
    getReferenceProps,
    getFloatingProps,
    /** Hidden until placed, then grows from the trigger (`motion-pop`). */
    floatingStyle: {
      ...floatingStyles,
      transformOrigin: originOf(middlewareData),
      opacity: isPositioned ? undefined : 0,
    } satisfies React.CSSProperties,
    positioned: isPositioned,
  }
}
