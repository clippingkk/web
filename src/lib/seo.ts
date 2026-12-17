import { APP_URL_ORIGIN } from '@/constants/config'

/**
 * Site-wide facts shared by page metadata, the social images, the sitemap and
 * structured data (docs/seo.md).
 */
export const SITE_NAME = 'ClippingKK'
export const SITE_URL = APP_URL_ORIGIN
export const TWITTER_HANDLE = '@AnnatarHe'

/** Every social image is a 1200×630 card, the size every network crops to. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const

/** The site's own card (src/app/opengraph-image.tsx), for pages with none. */
export const DEFAULT_OG_IMAGE = {
  url: `${SITE_URL}/opengraph-image`,
  ...OG_IMAGE_SIZE,
  alt: 'ClippingKK — the passages that stayed with you',
}

/** Languages the app is translated into, with their Open Graph locale. */
const OG_LOCALES = { en: 'en_US', zhCN: 'zh_CN', ko: 'ko_KR' } as const

export type SiteLanguage = keyof typeof OG_LOCALES

/** Maps a stored language code (`zh`, `zh-CN`, `ko`, …) to one we translate. */
export function siteLanguage(language?: string | null): SiteLanguage {
  const lng = (language ?? '').toLowerCase()
  if (lng.startsWith('zh')) return 'zhCN'
  if (lng.startsWith('ko')) return 'ko'
  return 'en'
}

/** `og:locale` for a language, and the others as `og:locale:alternate`. */
export function ogLocales(language?: string | null) {
  const current = siteLanguage(language)
  return {
    locale: OG_LOCALES[current],
    alternateLocale: Object.entries(OG_LOCALES)
      .filter(([key]) => key !== current)
      .map(([, value]) => value),
  }
}

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/g
const HAN_OR_KANA = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g

/**
 * The language a piece of reader content is written in, for the words around
 * it on a social image. Crawlers send no language cookie, so the reader's own
 * text is a better guide than the request, and the image stays the same for
 * every visitor (it is cached publicly).
 */
export function contentLanguage(...texts: (string | null | undefined)[]) {
  const text = texts.filter(Boolean).join(' ')
  const hangul = text.match(HANGUL)?.length ?? 0
  const han = text.match(HAN_OR_KANA)?.length ?? 0
  if (hangul > 0 && hangul >= han) return 'ko'
  if (han > 0) return 'zhCN'
  return 'en'
}

/** An absolute URL on this site for a path, or the URL itself if absolute. */
export function absoluteUrl(path: string) {
  return new URL(path, SITE_URL).toString()
}

/**
 * Text for a meta description: whitespace collapsed and cut at a word or
 * sentence boundary near `max` characters, with an ellipsis when cut.
 */
export function metaDescription(text: string | null | undefined, max = 160) {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const boundary = Math.max(
    cut.lastIndexOf(' '),
    cut.lastIndexOf('，'),
    cut.lastIndexOf('。'),
    cut.lastIndexOf(', '),
    cut.lastIndexOf('. ')
  )
  // CJK text has no spaces: keep the hard cut rather than lose most of it.
  const end = boundary > max * 0.6 ? boundary : cut.length
  return `${cut.slice(0, end).replace(/[\s,，。.;；:：、]+$/u, '')}…`
}
