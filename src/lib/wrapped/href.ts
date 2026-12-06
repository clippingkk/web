import type { Route } from 'next'

/** A reader's Wrapped for a year. Without `uid` it is the signed-in reader's. */
export function wrappedHref(year: number, uid?: number) {
  return `/report/wrapped/${year}${uid ? `?uid=${uid}` : ''}` as Route
}

/**
 * The year Wrapped is about right now: this year from December, and still
 * last year through November, when most of it is yet to be read.
 */
export function wrappedYear(now = new Date()) {
  const year = now.getUTCFullYear()
  return now.getUTCMonth() === 11 ? year : year - 1
}
