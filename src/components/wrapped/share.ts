import { saveFile } from '@/lib/save-file'
import { snapshotPng } from '@/lib/snapshot'

type ShareOptions = { fileName: string; title: string }

/**
 * Renders the summary card to a PNG and hands it to the system share sheet;
 * where files cannot be shared (most desktop browsers) it is downloaded.
 */
export async function shareWrappedCard(
  node: HTMLElement,
  options: ShareOptions
): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await snapshotPng(node, {
    scale: 3,
    backgroundColor: getComputedStyle(node).backgroundColor,
  })
  const file = new File([blob], options.fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: options.title })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError')
        return 'cancelled'
      throw error
    }
  }
  saveFile(blob, options.fileName)
  return 'saved'
}
