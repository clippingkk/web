type SnapshotOptions = {
  /** Output pixels per CSS pixel. */
  scale: number
  /** Painted behind the node, where its own background is transparent. */
  backgroundColor?: string
  /** CSS selectors of nodes that stay out of the image. */
  exclude?: string[]
}

/**
 * A browser paints an SVG snapshot before it has decoded the fonts inlined in
 * it, so the first raster falls back to system fonts. Paint throwaway frames
 * until two in a row match; the decoded fonts stay cached for the real export.
 */
async function settleSnapshotFonts(url: string) {
  let previous = ''
  for (let attempt = 0; attempt < 6; attempt++) {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(image, 0, 0)
    const frame = canvas.toDataURL()
    if (frame === previous) return
    previous = frame
    await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)))
  }
}

/**
 * Renders a node to a PNG with snapdom, loaded only when a reader exports.
 * The web fonts the node uses are inlined, since an SVG snapshot can't fetch them.
 */
export async function snapshotPng(
  node: HTMLElement,
  { scale, backgroundColor, exclude }: SnapshotOptions
): Promise<Blob> {
  const { snapdom } = await import('@zumer/snapdom')
  const snapshot = await snapdom(node, {
    scale,
    dpr: 1,
    embedFonts: true,
    backgroundColor: backgroundColor ?? null,
    exclude,
    excludeMode: 'remove',
  })
  // Best effort: an undecodable warm-up frame must not block the export.
  await settleSnapshotFonts(snapshot.url).catch(() => {})
  const blob = await snapshot.toBlob({ format: 'png' })
  if (!blob.size || blob.type !== 'image/png')
    throw new Error('Invalid PNG output')
  return blob
}
