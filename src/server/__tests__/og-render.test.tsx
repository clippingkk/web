// @vitest-environment node

import { describe, expect, it } from 'vitest'

import OGImageBook from '@/components/og/image-book'
import OGImageClipping from '@/components/og/image-clipping'
import OGImageProfile from '@/components/og/image-profile'
import OGImageSite from '@/components/og/image-site'

import { renderOgImage } from '../og/render'

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

/**
 * Satori refuses trees it can't lay out (a div with several children and no
 * `display: flex`, an unsupported style), so drawing every card with the real
 * font catches those before a crawler does.
 */
describe('social cards', () => {
  const cards = {
    site: <OGImageSite />,
    clipping: (
      <OGImageClipping
        content={'真正重要的东西，用眼睛是看不见的。'.repeat(12)}
        book={{ title: '小王子', author: '圣埃克苏佩里', cover: null }}
        reader={{ name: 'Leo', avatar: null }}
        language="zhCN"
      />
    ),
    book: (
      <OGImageBook
        book={{
          title: 'The Left Hand of Darkness',
          author: 'Ursula K. Le Guin',
          cover: null,
        }}
        reader={{ name: 'Leo', avatar: null }}
        highlights={1}
        excerpt="Light is the left hand of darkness."
        language="en"
      />
    ),
    profile: (
      <OGImageProfile
        reader={{ name: '안나', avatar: null, bio: '' }}
        highlights={1204}
        books={56}
        since={2019}
        excerpt={{ content: '나는 고양이로소이다', book: '고양이' }}
        language="ko"
      />
    ),
  }

  it.each(Object.entries(cards))(
    'draws the %s card',
    async (_, card) => {
      const response = await renderOgImage(card)
      expect(response.headers.get('content-type')).toBe('image/png')
      expect(response.headers.get('cache-control')).toContain('s-maxage=86400')
      const bytes = new Uint8Array(await response.arrayBuffer())
      expect(pngSize(bytes)).toEqual({ width: 1200, height: 630 })
    },
    30000
  )
})
