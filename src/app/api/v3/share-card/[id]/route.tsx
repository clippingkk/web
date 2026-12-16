import { ImageResponse } from 'next/og'
import { z } from 'zod'

import { APP_URL_ORIGIN } from '@/constants/config'
import { visibleClipping } from '@/server/ai/chat/library'
import { optionalUserId } from '@/server/auth'
import { ApiError } from '@/server/errors'
import { route } from '@/server/http'

/**
 * A highlight as a 4:5 image to post (the chat's `make_share_card`). The
 * reader's own highlight, or any public one; free, like every stored answer.
 */

const SIZE = { width: 1080, height: 1350 }

const STYLES = {
  paper: {
    background: '#FAF7F0',
    ink: '#1C1917',
    muted: '#78716C',
    accent: '#2563EB',
    mark: 'transparent',
  },
  ink: {
    background: '#111318',
    ink: '#F5F1E8',
    muted: '#A8A29E',
    accent: '#60A5FA',
    mark: 'transparent',
  },
  marker: {
    background: '#FAF7F0',
    ink: '#1C1917',
    muted: '#78716C',
    accent: '#2563EB',
    mark: '#FDE68A',
  },
} as const

const querySchema = z.object({
  style: z.enum(['paper', 'ink', 'marker']).catch('paper'),
  note: z.string().max(140).optional().catch(undefined),
})

let font: Promise<ArrayBuffer> | undefined
function loadFont() {
  font ??= fetch(new URL('/LXGWWenKai-Regular.ttf', APP_URL_ORIGIN)).then(
    (response) => {
      if (!response.ok) throw new Error(`font: HTTP ${response.status}`)
      return response.arrayBuffer()
    }
  )
  font.catch(() => (font = undefined))
  return font
}

function quoteSize(length: number) {
  if (length > 320) return 38
  if (length > 200) return 46
  if (length > 110) return 56
  return 68
}

type Context = { params: Promise<{ id: string }> }

export const GET = route(async (request, context) => {
  const { id: raw } = await (context as Context).params
  const id = Number(raw)
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError('Highlight not found', 404, 'NOT_FOUND')
  const userId = await optionalUserId(request)
  const params = new URL(request.url).searchParams
  const { style, note } = querySchema.parse({
    style: params.get('style') ?? undefined,
    note: params.get('note') ?? undefined,
  })
  const origin = new URL(request.url).origin
  const clipping = await visibleClipping(
    {
      userId: userId ?? 0,
      timeZone: 'UTC',
      url: (path) => new URL(path, origin).toString(),
    },
    id
  )
  if (!clipping) throw new ApiError('Highlight not found', 404, 'NOT_FOUND')
  const colors = STYLES[style]
  const content =
    clipping.content.length > 480
      ? `${clipping.content.slice(0, 470).trimEnd()}…`
      : clipping.content
  const byline = [clipping.book.title, clipping.book.author]
    .filter(Boolean)
    .join(' · ')

  const image = new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '120px 96px 96px',
        background: colors.background,
        color: colors.ink,
        fontFamily: 'LXGWWenKai',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 120, lineHeight: 0.6, color: colors.accent }}>
          “
        </div>
        <div
          style={{
            display: 'flex',
            marginTop: 32,
            fontSize: quoteSize(content.length),
            lineHeight: 1.5,
            backgroundColor: colors.mark,
            padding: colors.mark === 'transparent' ? 0 : '4px 12px',
          }}
        >
          {content}
        </div>
        {note ? (
          <div
            style={{
              display: 'flex',
              marginTop: 48,
              paddingLeft: 24,
              borderLeft: `4px solid ${colors.accent}`,
              fontSize: 34,
              lineHeight: 1.5,
              color: colors.muted,
            }}
          >
            {note}
          </div>
        ) : null}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', fontSize: 36 }}>{byline}</div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 28,
            color: colors.muted,
          }}
        >
          <span>{clipping.owner.name}</span>
          <span>ClippingKK</span>
        </div>
      </div>
    </div>,
    {
      ...SIZE,
      fonts: [
        {
          name: 'LXGWWenKai',
          data: await loadFont(),
          style: 'normal',
          weight: 400,
        },
      ],
    }
  )
  image.headers.set(
    'Cache-Control',
    clipping.visible ? 'public, max-age=3600' : 'private, max-age=300'
  )
  return image
}, 'ai.share_card')
