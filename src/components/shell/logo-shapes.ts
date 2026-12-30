/** The logo on the app icon's 1024 grid, shared by the mark and the live logo. */
export const LOGO_VIEW_BOX = '169.9 254.7 684.2 502.6'

/** The K, drawn from its own corner; place it with `LOGO_K_PLACE`. */
export const LOGO_K =
  'M392 479Q366 479 347 473Q328 467 315 456Q301 446 291 431Q281 417 273 401L186 240L158 268V428Q158 447 163 453Q167 459 180 460L207 462V470H0V462L31 460Q43 460 47 453Q51 446 51 426V38Q51 23 47 16Q42 10 28 9L0 8V0H209V8L178 9Q166 10 162 17Q158 24 158 41V251L360 49Q370 39 370 31Q371 23 363 17Q355 11 339 10L311 8L312 0H456V8L436 11Q426 12 417 16Q408 21 397 30Q386 39 370 55L259 167L379 381Q393 404 404 418Q415 431 426 437Q437 443 449 443Q456 443 464 441Q472 438 479 434L483 439Q467 458 444 469Q421 479 392 479Z'
export const LOGO_K_PLACE = 'translate(282.3 254.7)'
/** The gap the K cuts out of the band, so the two never touch. */
export const LOGO_GAP = 31

export type Point = readonly [x: number, y: number]
/** Top left, top right, bottom right, bottom left. */
export type BandCorners = readonly [Point, Point, Point, Point]

export const LOGO_BAND: BandCorners = [
  [207, 568],
  [857, 522.5],
  [810, 713.5],
  [167, 758.5],
]
const RADIUS = 17

export function mix(from: Point, to: Point, by: number): Point {
  return [from[0] + (to[0] - from[0]) * by, from[1] + (to[1] - from[1]) * by]
}

/** The part of the band between two shares of its length. */
export function bandBetween(start: number, end: number): BandCorners {
  const [topLeft, topRight, bottomRight, bottomLeft] = LOGO_BAND
  return [
    mix(topLeft, topRight, start),
    mix(topLeft, topRight, end),
    mix(bottomLeft, bottomRight, end),
    mix(bottomLeft, bottomRight, start),
  ]
}

/** A band with rounded corners through four points. */
export function bandPath(corners: BandCorners): string {
  const near = (from: Point, to: Point) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    if (length === 0) return from
    return mix(from, to, Math.min(RADIUS, length / 2) / length)
  }
  const write = (point: Point) =>
    `${point[0].toFixed(1)} ${point[1].toFixed(1)}`
  return `${corners
    .map((corner, i) => {
      const before = corners[(i + 3) % 4] as Point
      const after = corners[(i + 1) % 4] as Point
      return `${i === 0 ? 'M' : 'L'}${write(near(corner, before))}Q${write(corner)} ${write(near(corner, after))}`
    })
    .join('')}Z`
}

export const LOGO_BAND_PATH = bandPath(LOGO_BAND)
