import type { Middleware } from '@floating-ui/react'

export type AnchorOrigin = { x: number; y: number }

/**
 * Where a floating panel should grow from: its edge that faces the anchor, at
 * the point nearest the anchor's centre. Put it last, after `shift`, so it
 * sees the final position. The same rule is patched into lake-ui's Menu and
 * Popover (patches/@annatarhe__lake-ui.patch).
 */
export function anchorOrigin(): Middleware {
  return {
    name: 'anchorOrigin',
    fn({ placement, rects, x, y }) {
      const side = placement.split('-')[0]
      const { floating, reference } = rects
      const clamp = (value: number, max: number) =>
        Math.min(Math.max(value, 0), max)
      const data: AnchorOrigin = {
        x:
          side === 'left'
            ? floating.width
            : side === 'right'
              ? 0
              : clamp(reference.x + reference.width / 2 - x, floating.width),
        y:
          side === 'top'
            ? floating.height
            : side === 'bottom'
              ? 0
              : clamp(reference.y + reference.height / 2 - y, floating.height),
      }
      return { data }
    },
  }
}

/** `transform-origin` for what `anchorOrigin` found, if it has run. */
export function originOf(data: Record<string, unknown>) {
  const origin = data.anchorOrigin as AnchorOrigin | undefined
  return origin ? `${origin.x}px ${origin.y}px` : undefined
}
