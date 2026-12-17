import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { APP_URL_ORIGIN } from '@/constants/config'

export const OG_FONT_FAMILY = 'LXGWWenKai'

/**
 * LXGW WenKai (CJK and Latin) for every generated image. It is 19 MB, so it is
 * read from disk once per server and the same buffer is handed to satori,
 * which then reuses its parsed copy. `public/` sits next to the server in the
 * Docker image (Dockerfile), and in the repository when developing; the
 * public URL is the fallback for any other layout.
 */
let font: Promise<ArrayBuffer> | undefined
export function ogFont() {
  font ??= readFile(join(process.cwd(), 'public', 'LXGWWenKai-Regular.ttf'))
    .then(
      (buffer) =>
        buffer.buffer.slice(
          buffer.byteOffset,
          buffer.byteOffset + buffer.byteLength
        ) as ArrayBuffer
    )
    .catch(async () => {
      const response = await fetch(
        new URL('/LXGWWenKai-Regular.ttf', APP_URL_ORIGIN)
      )
      if (!response.ok) throw new Error(`og font: HTTP ${response.status}`)
      return response.arrayBuffer()
    })
  font.catch(() => (font = undefined))
  return font
}

export async function ogFonts() {
  return [
    {
      name: OG_FONT_FAMILY,
      data: await ogFont(),
      style: 'normal' as const,
      weight: 400 as const,
    },
  ]
}

/** Formats satori can draw. WebP and AVIF covers fall back to the drawn cover. */
const DRAWABLE = /^image\/(png|jpe?g|gif|svg\+xml)$/
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const IMAGE_TIMEOUT_MS = 3000

/**
 * A cover or avatar as a data URI, or null when it is missing, slow, too big
 * or in a format satori can't draw. Fetching it here, with a timeout, keeps a
 * slow image host from failing the whole card: the card draws without it.
 */
export async function remoteImage(
  url: string | null | undefined
): Promise<string | null> {
  if (!url || !/^https?:\/\//.test(url)) return null
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
      headers: { accept: 'image/png,image/jpeg,image/gif,image/svg+xml' },
    })
    if (!response.ok) return null
    const type = (response.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase()
    if (!DRAWABLE.test(type)) return null
    const length = Number(response.headers.get('content-length') ?? 0)
    if (length > MAX_IMAGE_BYTES) return null
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.byteLength > MAX_IMAGE_BYTES) return null
    return `data:${type};base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}
