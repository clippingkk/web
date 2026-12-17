import type { MiddlewareState } from '@floating-ui/react'

import { anchorOrigin, originOf } from '../floating'

// A 40×40 trigger at (100, 500) and a 240×200 popover.
const rects = {
  reference: { x: 100, y: 500, width: 40, height: 40 },
  floating: { x: 0, y: 0, width: 240, height: 200 },
}

async function origin(placement: string, x: number, y: number) {
  const result = await anchorOrigin().fn({
    placement,
    rects,
    x,
    y,
  } as unknown as MiddlewareState)
  return result.data
}

test('above the trigger it grows from its bottom edge, under the trigger', async () => {
  // top-start: left edges line up, so the trigger's centre is 20px in
  expect(await origin('top-start', 100, 292)).toEqual({ x: 20, y: 200 })
  // top-end: right edges line up
  expect(await origin('top-end', -100, 292)).toEqual({ x: 220, y: 200 })
})

test('below, left of and right of the trigger', async () => {
  expect(await origin('bottom', 0, 548)).toEqual({ x: 120, y: 0 })
  expect(await origin('right', 148, 420)).toEqual({ x: 0, y: 100 })
  // left-end: bottom edges line up, so the centre is 20px above the bottom
  expect(await origin('left-end', -148, 340)).toEqual({ x: 240, y: 180 })
})

test('a trigger beyond the popover (shifted) clamps to its edge', async () => {
  expect(await origin('top', 400, 292)).toEqual({ x: 0, y: 200 })
})

test('originOf reads the middleware data as a transform-origin', () => {
  expect(originOf({ anchorOrigin: { x: 20, y: 200 } })).toBe('20px 200px')
  expect(originOf({})).toBeUndefined()
})
