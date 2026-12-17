import type React from 'react'

import en from '@/locales/en/common.json'
import ko from '@/locales/ko/common.json'
import zhCN from '@/locales/zhCN/common.json'

/**
 * Shared pieces of the 1200×630 social cards (docs/seo.md). They are drawn by
 * satori (next/og), which knows flexbox and inline styles only: every element
 * with more than one child is `display: flex`, and nothing here may use
 * Tailwind. Colours are the reading room's paper theme (src/styles/theme.css).
 */
export const OG = {
  paper: '#F7F5F0',
  surface: '#FFFEFB',
  muted: '#EFECE5',
  ink: '#1C1A17',
  inkMuted: '#57524B',
  inkSubtle: '#736C63',
  line: '#E4DFD5',
  lineStrong: '#D1CBBF',
  accent: '#2563EB',
  marker: '#F2D675',
} as const

export type OgLanguage = 'en' | 'zhCN' | 'ko'

const OG_STRINGS = { en: en.og, zhCN: zhCN.og, ko: ko.og }

type OgKey =
  | 'tagline'
  | 'lead'
  | 'highlightedBy'
  | 'fromShelf'
  | 'readingSince'
  | 'untitledBook'

/**
 * The card's words in one language. Cards are cached publicly and crawlers
 * send no language cookie, so the language comes from the content
 * (contentLanguage in src/lib/seo.ts), not from i18next's request state.
 */
export function ogStrings(language: OgLanguage) {
  const strings: Record<string, string> = OG_STRINGS[language]
  const plural = new Intl.PluralRules(language === 'zhCN' ? 'zh' : language)
  const number = new Intl.NumberFormat(language === 'zhCN' ? 'zh-CN' : language)
  return {
    t(key: OgKey, values: Record<string, string | number> = {}) {
      return strings[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
        String(values[name] ?? '')
      )
    },
    /** "1,204 highlights": the number and its noun, in the right plural. */
    count(key: 'highlights' | 'books', value: number) {
      const form = plural.select(value)
      const noun = strings[`${key}_${form}`] ?? strings[`${key}_other`]
      return { value: number.format(value), noun }
    },
  }
}

/** Cuts text to about `max` characters, at a word when there is one near. */
export function clampText(text: string, max: number) {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.7 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** The logo (src/assets/logo-light.svg) as inline SVG. */
export function OgLogo({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024">
      <rect width="1024" height="1024" rx="224" fill={OG.surface} />
      <path
        fill={OG.marker}
        d="M220 567L215 569L211 574L210 577L170 740L171 748L175 754L180 757L185 757L435 740L282 740L277 739L274 737L270 733L268 730L267 725L268 714L270 709L271 707L273 705L279 702L314 700L316 699L317 698L318 682L318 559ZM596 729L584 720L574 710L564 699L555 686L545 668L480 548L456 550L456 684L457 699L463 700L491 702L493 703L498 705L502 709L504 712L505 717L504 728L503 730L500 735ZM764 717L804 714L809 711L813 706L814 703L854 540L854 535L851 528L844 524L839 523L624 538L677 633L692 655L704 670L710 675L716 679L722 681L729 683L735 682L742 681L759 674L761 674L767 675L771 678L777 685L780 690L780 696L779 698L777 703Z"
      />
      <path
        fill={OG.accent}
        transform="translate(282.3 254.7)"
        d="M392 479Q366 479 347 473Q328 467 315 456Q301 446 291 431Q281 417 273 401L186 240L158 268V428Q158 447 163 453Q167 459 180 460L207 462V470H0V462L31 460Q43 460 47 453Q51 446 51 426V38Q51 23 47 16Q42 10 28 9L0 8V0H209V8L178 9Q166 10 162 17Q158 24 158 41V251L360 49Q370 39 370 31Q371 23 363 17Q355 11 339 10L311 8L312 0H456V8L436 11Q426 12 417 16Q408 21 397 30Q386 39 370 55L259 167L379 381Q393 404 404 418Q415 431 426 437Q437 443 449 443Q456 443 464 441Q472 438 479 434L483 439Q467 458 444 469Q421 479 392 479Z"
      />
    </svg>
  )
}

/** Logo and name, as the cards sign off. */
export function OgBrand({ size = 44 }: { size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          borderRadius: size * 0.22,
          border: `1px solid ${OG.line}`,
        }}
      >
        <OgLogo size={size} />
      </div>
      <div style={{ fontSize: size * 0.6, color: OG.ink, letterSpacing: 0.5 }}>
        ClippingKK
      </div>
    </div>
  )
}

/** A round avatar, or the reader's initial when there is no usable image. */
export function OgAvatar({
  src,
  name,
  size,
}: {
  src: string | null
  name: string
  size: number
}) {
  if (src)
    return (
      <img
        src={src}
        width={size}
        height={size}
        alt=""
        style={{
          borderRadius: size / 2,
          objectFit: 'cover',
          border: `2px solid ${OG.surface}`,
        }}
      />
    )
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: size / 2,
        background: OG.accent,
        color: '#FFFFFF',
        fontSize: size * 0.45,
      }}
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? 'K'}
    </div>
  )
}

/**
 * A book cover, or a drawn one (title on muted paper with a marker band)
 * when Wenqu has none or the image can't be fetched.
 */
export function OgCover({
  src,
  title,
  width,
  height,
}: {
  src: string | null
  title: string
  width: number
  height: number
}) {
  const frame: React.CSSProperties = {
    width,
    height,
    borderRadius: 8,
    boxShadow:
      '0 1px 2px rgba(28, 26, 23, 0.10), 0 18px 40px -12px rgba(28, 26, 23, 0.35)',
  }
  if (src)
    return (
      <img
        src={src}
        width={width}
        height={height}
        alt=""
        style={{ ...frame, objectFit: 'cover' }}
      />
    )
  return (
    <div
      style={{
        ...frame,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: width * 0.1,
        background: OG.muted,
        border: `1px solid ${OG.lineStrong}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          fontSize: Math.round(width * 0.11),
          lineHeight: 1.35,
          color: OG.ink,
        }}
      >
        {clampText(title, 40)}
      </div>
      <div
        style={{
          display: 'flex',
          height: Math.round(width * 0.06),
          width: '55%',
          background: OG.marker,
        }}
      />
    </div>
  )
}

/** The paper card every image is drawn on, with a thin accent rule on top. */
export function OgFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: OG.paper,
        color: OG.ink,
        fontFamily: 'LXGWWenKai',
      }}
    >
      <div style={{ display: 'flex', height: 8, background: OG.accent }} />
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          padding: '52px 72px 48px',
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** The bottom line: brand on the left, the site's address on the right. */
export function OgFooter({ left }: { left?: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: `1px solid ${OG.line}`,
        paddingTop: 24,
      }}
    >
      {left ?? <OgBrand />}
      <div style={{ fontSize: 24, color: OG.inkSubtle }}>
        clippingkk.annatarhe.com
      </div>
    </div>
  )
}

const WIDE =
  /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/

/** About how many ems a string sets in: CJK is one em a glyph, Latin about half. */
export function textEms(text: string) {
  let ems = 0
  for (const char of text) ems += WIDE.test(char) ? 1 : 0.55
  return ems
}

/**
 * The largest of `sizes` (px) at which `text` fits a `width`×`height` box at
 * `lineHeight`, and the text cut to fit at the smallest size when even that
 * is too long. Line breaks are estimated, so the box keeps some slack.
 */
export function fitText(
  text: string,
  box: { width: number; height: number; lineHeight: number },
  sizes: number[]
) {
  const flat = text.replace(/\s+/g, ' ').trim()
  const ems = textEms(flat)
  const linesAt = (size: number) => Math.ceil((ems * size) / box.width)
  for (const size of sizes) {
    if (linesAt(size) * size * box.lineHeight <= box.height)
      return { size, text: flat }
  }
  const size = sizes[sizes.length - 1]
  const lines = Math.max(1, Math.floor(box.height / (size * box.lineHeight)))
  const budget = (lines * box.width) / size - 1
  let used = 0
  let end = 0
  for (const char of flat) {
    const w = WIDE.test(char) ? 1 : 0.55
    if (used + w > budget) break
    used += w
    end += char.length
  }
  return { size, text: clampText(flat, end) }
}
