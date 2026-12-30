'use client'

import { useEffect, useId, useRef } from 'react'

import { cn } from '@/lib/utils'

import {
  type BandCorners,
  bandBetween,
  bandPath,
  LOGO_BAND,
  LOGO_BAND_PATH,
  LOGO_GAP,
  LOGO_K,
  LOGO_K_PLACE,
  LOGO_VIEW_BOX,
  type Point,
} from './logo-shapes'

type LiveLogoProps = {
  className?: string
}

/** How far a corner leans toward the pointer, and from how far away. */
const LEAN = 58
const REACH = 360

/** Where the corner of a resting band goes with the pointer at `pointer`. */
export function leanToward(corner: Point, pointer: Point): Point {
  const dx = pointer[0] - corner[0]
  const dy = pointer[1] - corner[1]
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return corner
  const pull =
    LEAN * Math.exp(-((distance / REACH) ** 2)) * Math.min(1, distance / 90)
  return [
    corner[0] + (dx / distance) * pull,
    corner[1] + (dy / distance) * pull,
  ]
}

/** The share of the band drawn when the pen is at `x` on the logo's grid. */
export function drawnTo(x: number) {
  return Math.max(0.02, Math.min(1.04, (x - 187) / 646))
}

/**
 * The logo at a size worth playing with: the band leans toward the pointer,
 * and dragging across draws it by hand. It is decoration, so it takes no focus
 * and says nothing; with reduced motion it holds still. The animation frame
 * runs only while something moves.
 */
function LiveLogo({ className }: LiveLogoProps) {
  const mask = useId()
  const svgRef = useRef<SVGSVGElement>(null)
  const bandRef = useRef<SVGPathElement>(null)
  const letterRef = useRef<SVGPathElement>(null)

  useEffect(() => {
    const svg = svgRef.current
    const band = bandRef.current
    const letter = letterRef.current
    if (!svg || !band || !letter) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const corners = LOGO_BAND.map(([x, y]) => ({ x, y, vx: 0, vy: 0 }))
    let pointer: Point | null = null
    let drawn: number | null = null
    let dip = 0
    let frame = 0
    let last = 0

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000))
      last = now
      const goal = bandBetween(0, drawn ?? 1)
      const [stiffness, damping] = drawn === null ? [260, 19] : [900, 52]
      let moving = 0
      corners.forEach((corner, i) => {
        const rest = goal[i] as Point
        const [x, y] =
          pointer && drawn === null ? leanToward(rest, pointer) : rest
        corner.vx += ((x - corner.x) * stiffness - corner.vx * damping) * dt
        corner.vy += ((y - corner.y) * stiffness - corner.vy * damping) * dt
        corner.x += corner.vx * dt
        corner.y += corner.vy * dt
        moving = Math.max(
          moving,
          Math.abs(corner.vx),
          Math.abs(corner.vy),
          Math.abs(x - corner.x),
          Math.abs(y - corner.y)
        )
      })
      const press = drawn === null ? 0 : 9
      dip += (press - dip) * Math.min(1, dt * 18)
      band.setAttribute(
        'd',
        bandPath(
          corners.map((c) => [c.x, c.y] as const) as unknown as BandCorners
        )
      )
      letter.setAttribute(
        'transform',
        `translate(0 ${dip.toFixed(2)}) ${LOGO_K_PLACE}`
      )
      frame =
        moving > 0.2 || Math.abs(press - dip) > 0.05
          ? requestAnimationFrame(step)
          : 0
    }
    const wake = () => {
      if (frame || reduced.matches) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
    const place = (event: PointerEvent): Point => {
      const box = svg.getBoundingClientRect()
      const view = svg.viewBox.baseVal
      return [
        view.x + ((event.clientX - box.left) / box.width) * view.width,
        view.y + ((event.clientY - box.top) / box.height) * view.height,
      ]
    }
    const onMove = (event: PointerEvent) => {
      pointer = place(event)
      if (drawn !== null) drawn = drawnTo(pointer[0])
      wake()
    }
    const onDown = (event: PointerEvent) => {
      if (reduced.matches || event.button !== 0) return
      svg.setPointerCapture(event.pointerId)
      pointer = place(event)
      drawn = drawnTo(pointer[0])
      wake()
    }
    const onUp = () => {
      drawn = null
      wake()
    }
    const onLeave = () => {
      pointer = null
      wake()
    }
    svg.addEventListener('pointermove', onMove)
    svg.addEventListener('pointerdown', onDown)
    svg.addEventListener('pointerup', onUp)
    svg.addEventListener('pointercancel', onUp)
    svg.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      svg.removeEventListener('pointermove', onMove)
      svg.removeEventListener('pointerdown', onDown)
      svg.removeEventListener('pointerup', onUp)
      svg.removeEventListener('pointercancel', onUp)
      svg.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <svg
      ref={svgRef}
      viewBox={LOGO_VIEW_BOX}
      aria-hidden="true"
      focusable="false"
      className={cn(
        'h-32 w-auto shrink-0 cursor-crosshair touch-pan-y overflow-visible select-none',
        className
      )}
    >
      <mask
        id={mask}
        maskUnits="userSpaceOnUse"
        x="0"
        y="100"
        width="1024"
        height="824"
      >
        <rect y="100" width="1024" height="824" fill="#fff" />
        <path
          transform={LOGO_K_PLACE}
          d={LOGO_K}
          fill="#000"
          stroke="#000"
          strokeWidth={LOGO_GAP}
          strokeLinejoin="round"
        />
      </mask>
      {/* Catches the pointer between the letter and the band. */}
      <rect x="100" y="200" width="824" height="620" fill="transparent" />
      <g mask={`url(#${mask})`}>
        <path ref={bandRef} className="fill-marker-solid" d={LOGO_BAND_PATH} />
      </g>
      <path
        ref={letterRef}
        className="fill-lake-accent-text"
        transform={LOGO_K_PLACE}
        d={LOGO_K}
      />
    </svg>
  )
}

export default LiveLogo
