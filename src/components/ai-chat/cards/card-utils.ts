'use client'

/** "Apr 3" this year, "Apr 3, 2024" before it. */
export function shortDate(iso: string, language: string, now = new Date()) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat(language, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

export function longDate(iso: string, language: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(date)
}

export function shareCardSrc(
  clippingId: number,
  style: string,
  note?: string | null
) {
  const params = new URLSearchParams({ style })
  if (note?.trim()) params.set('note', note.trim())
  return `/api/v3/share-card/${clippingId}?${params}`
}

async function shareCardBlob(src: string) {
  const response = await fetch(src)
  if (!response.ok) throw new Error(`share card: HTTP ${response.status}`)
  return response.blob()
}

export async function downloadShareCard(src: string, clippingId: number) {
  const blob = await shareCardBlob(src)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `clippingkk-${clippingId}.png`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** Copies the PNG; false where the browser cannot put images on the clipboard. */
export async function copyShareCard(src: string) {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false
  }
  try {
    // A promise keeps Safari's user-gesture window open while the image loads.
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': shareCardBlob(src) }),
    ])
    return true
  } catch {
    return false
  }
}
