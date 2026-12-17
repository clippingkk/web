import { Literata } from 'next/font/google'

/*
 * Literata for titles, quotes and book names (`font-reading`). next/font
 * self-hosts it at build time and adds a fallback with Literata's metrics,
 * so text doesn't jump when the font arrives.
 *
 * Upright text is one variable file (every weight in ~53 KB), preloaded so
 * headings swap to Literata sooner. Italic is only used in quotes and
 * answers, so it is a static 400 that loads when a page uses it, not
 * preloaded. Both calls declare the same `Literata` family, so `<em>` picks
 * the real italic instead of a slanted upright.
 *
 * LXGW WenKai stays a CSS import: it is split into hundreds of unicode-range
 * files the browser picks from by character.
 */
export const literata = Literata({
  subsets: ['latin'],
  style: 'normal',
  display: 'swap',
  variable: '--font-literata',
})

export const literataItalic = Literata({
  subsets: ['latin'],
  style: 'italic',
  weight: '400',
  display: 'swap',
  preload: false,
  // Only here so the @font-face ships; --font-literata names the family.
  variable: '--font-literata-italic',
})
