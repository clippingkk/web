import { snapshotPng } from '@/lib/snapshot'

/** Prepare the exact original bytes for both the visible poster and capture. */
export async function prepareImage(
  url: string,
  signal: AbortSignal,
  retry = false
): Promise<string> {
  const response = await fetch(url, {
    signal,
    mode: 'cors',
    cache: retry ? 'reload' : 'default',
  })
  if (!response.ok) throw new Error('Image request failed')
  const blob = await response.blob()
  if (!blob.type.startsWith('image/')) throw new Error('Invalid image response')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Image could not be read'))
    reader.readAsDataURL(blob)
  })
}

export async function decodeImages(element: HTMLElement) {
  await Promise.all(
    Array.from(element.querySelectorAll('img')).map((image) => image.decode())
  )
}

/**
 * Request each run of text in the font it is actually set in, so the browser
 * fetches only the unicode-range subsets the poster needs. Only the leading
 * family is requested: load() would otherwise fetch every family in the stack
 * that covers the text. A failed face degrades to the serif fallback instead
 * of blocking the save.
 */
export async function loadPosterFonts(element: HTMLElement) {
  const runs = new Map<string, string>()
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim()
    if (!text || !node.parentElement) continue
    const style = getComputedStyle(node.parentElement)
    const family = style.fontFamily.split(',')[0].trim() || 'serif'
    const font = `${style.fontStyle || 'normal'} ${style.fontWeight || 400} 16px ${family}`
    runs.set(font, (runs.get(font) ?? '') + text)
  }
  await Promise.allSettled(
    Array.from(runs, ([font, text]) => document.fonts?.load?.(font, text))
  )
  await document.fonts?.ready
}

export async function capturePoster(element: HTMLElement): Promise<Blob> {
  await loadPosterFonts(element)
  await decodeImages(element)
  const height = element.scrollHeight
  // Conservative mobile canvas budget; never silently crop a long quote.
  if (height * 3 > 16384 || 1125 * height * 3 > 16_000_000) {
    throw new Error('poster-too-large')
  }
  // A narrow-screen preview has a scaled ancestor. Capture an identical,
  // unscaled copy so viewport width never changes the exported dimensions.
  const holder = document.createElement('div')
  holder.setAttribute('aria-hidden', 'true')
  holder.style.cssText =
    'position:fixed;left:-10000px;top:0;width:375px;pointer-events:none'
  const copy = element.cloneNode(true) as HTMLElement
  holder.append(copy)
  document.body.append(holder)
  try {
    await decodeImages(copy)
    return await snapshotPng(copy, { scale: 3 })
  } finally {
    holder.remove()
  }
}

export function posterFilename(
  title: string,
  author: string,
  suffix: string | number
) {
  return Array.from(`clippingkk-${title}-${author}-${suffix}.png`)
    .map((character) => (character.charCodeAt(0) < 32 ? '-' : character))
    .join('')
    .replace(/[<>:"/\\|?*]/g, '-')
}
