import { describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'zhCN' }) }),
}))

import { buildPageMetadata, pageMetadata } from '../metadata'
import {
  contentLanguage,
  DEFAULT_OG_IMAGE,
  metaDescription,
  ogLocales,
  SITE_URL,
  siteLanguage,
} from '../seo'
import {
  bookNode,
  profilePageJsonLd,
  quotationJsonLd,
  serializeJsonLd,
} from '../structured-data'

describe('languages', () => {
  it('maps stored codes to the languages we translate', () => {
    expect(siteLanguage('zh-CN')).toBe('zhCN')
    expect(siteLanguage('zh')).toBe('zhCN')
    expect(siteLanguage('ko')).toBe('ko')
    expect(siteLanguage('fr')).toBe('en')
    expect(siteLanguage(undefined)).toBe('en')
  })

  it('names the Open Graph locale and the others as alternates', () => {
    expect(ogLocales('zhCN')).toEqual({
      locale: 'zh_CN',
      alternateLocale: ['en_US', 'ko_KR'],
    })
    expect(ogLocales(null).locale).toBe('en_US')
  })

  it('reads the language of reader content from its script', () => {
    expect(contentLanguage('人生如逆旅，我亦是行人。')).toBe('zhCN')
    expect(contentLanguage('Call me Ishmael.')).toBe('en')
    expect(contentLanguage('나는 고양이로소이다')).toBe('ko')
    // A Chinese title outweighs an English name.
    expect(contentLanguage('Leo', '三体')).toBe('zhCN')
    expect(contentLanguage(null, undefined)).toBe('en')
  })
})

describe('metaDescription', () => {
  it('keeps short text and collapses whitespace', () => {
    expect(metaDescription('  one\n\n two  ')).toBe('one two')
  })

  it('cuts long Latin text at a word', () => {
    const text = 'word '.repeat(60)
    const cut = metaDescription(text, 50)
    expect(cut.length).toBeLessThanOrEqual(50)
    expect(cut.endsWith('word…')).toBe(true)
  })

  it('cuts CJK text without spaces hard', () => {
    const cut = metaDescription('字'.repeat(300), 100)
    expect(cut).toBe(`${'字'.repeat(99)}…`)
  })
})

describe('buildPageMetadata', () => {
  it('adds the site name once and keeps the title out of the template', () => {
    const meta = buildPageMetadata({ title: 'Square' })
    expect(meta.title).toEqual({ absolute: 'Square · ClippingKK' })
    expect(
      buildPageMetadata({ title: 'ClippingKK — ask your highlights' }).title
    ).toEqual({ absolute: 'ClippingKK — ask your highlights' })
  })

  it('sets canonical, locale and the site card by default', () => {
    const meta = buildPageMetadata(
      { title: 'About', description: 'Hi', path: '/about' },
      'zhCN'
    )
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/about`)
    expect(meta.openGraph).toMatchObject({
      url: `${SITE_URL}/about`,
      locale: 'zh_CN',
      siteName: 'ClippingKK',
      images: [DEFAULT_OG_IMAGE],
    })
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' })
    expect(meta.robots).toBeUndefined()
  })

  it("leaves images out for a segment's own opengraph-image file", () => {
    const meta = buildPageMetadata({ title: 'x', image: 'file' })
    expect(meta.openGraph).not.toHaveProperty('images')
    expect(meta.twitter).not.toHaveProperty('images')
  })

  it('makes a card path absolute', () => {
    const meta = buildPageMetadata({
      title: 'x',
      image: '/dash/leo/card.png',
    })
    expect(meta.openGraph?.images).toEqual([
      {
        url: `${SITE_URL}/dash/leo/card.png`,
        width: 1200,
        height: 630,
      },
    ])
  })

  it('keeps private pages out of the index', () => {
    expect(buildPageMetadata({ title: 'x', noindex: true }).robots).toEqual({
      index: false,
      follow: true,
    })
  })

  it('describes books, articles and profiles', () => {
    expect(
      buildPageMetadata({
        title: 'x',
        type: 'book',
        book: { isbn: '9787536692930', authors: ['刘慈欣'] },
      }).openGraph
    ).toMatchObject({
      type: 'book',
      isbn: '9787536692930',
      authors: ['刘慈欣'],
    })
    expect(
      buildPageMetadata({
        title: 'x',
        type: 'article',
        article: { publishedTime: '2026-01-01T00:00:00Z' },
      }).openGraph
    ).toMatchObject({ type: 'article', publishedTime: '2026-01-01T00:00:00Z' })
    expect(
      buildPageMetadata({
        title: 'x',
        type: 'profile',
        profile: { username: 'leo' },
      }).openGraph
    ).toMatchObject({ type: 'profile', username: 'leo' })
  })

  it('links a feed', () => {
    const meta = buildPageMetadata({
      title: 'x',
      feed: { path: '/api/rss/user/1/clippings', title: 'Leo' },
    })
    expect(meta.alternates?.types).toEqual({
      'application/atom+xml': [
        { url: `${SITE_URL}/api/rss/user/1/clippings`, title: 'Leo' },
      ],
    })
  })

  it('reads the language from the cookie', async () => {
    const meta = await pageMetadata({ title: 'x' })
    expect(meta.openGraph).toMatchObject({ locale: 'zh_CN' })
  })
})

describe('structured data', () => {
  it('escapes markup so a highlight cannot end the script', () => {
    const json = serializeJsonLd({ text: '</script><script>alert(1)</script>' })
    expect(json).not.toContain('<')
    expect(JSON.parse(json).text).toBe('</script><script>alert(1)</script>')
  })

  it('splits Wenqu authors and leaves out blanks', () => {
    expect(
      bookNode({
        title: '三体',
        author: '刘慈欣 / 译者',
        isbn: '',
        cover: null,
      })
    ).toEqual({
      '@type': 'Book',
      name: '三体',
      author: [
        { '@type': 'Person', name: '刘慈欣' },
        { '@type': 'Person', name: '译者' },
      ],
    })
  })

  it('describes a highlight as a quotation from its book', () => {
    const data = quotationJsonLd({
      url: '/dash/leo/clippings/1',
      text: 'A passage',
      book: { title: 'Book', author: 'Author' },
      reader: { name: 'Leo', url: '/dash/leo/profile' },
    })
    expect(data).toMatchObject({
      '@type': 'Quotation',
      url: `${SITE_URL}/dash/leo/clippings/1`,
      isPartOf: { '@type': 'Book', name: 'Book' },
      creator: [{ '@type': 'Person', name: 'Author' }],
      author: { name: 'Leo', url: `${SITE_URL}/dash/leo/profile` },
    })
  })

  it('describes a reader as a profile page', () => {
    expect(
      profilePageJsonLd({
        url: '/dash/leo/profile',
        name: 'Leo',
        slug: 'leo',
        bio: '',
        highlights: 3,
      })
    ).toMatchObject({
      '@type': 'ProfilePage',
      mainEntity: { '@type': 'Person', name: 'Leo', alternateName: 'leo' },
    })
  })
})
