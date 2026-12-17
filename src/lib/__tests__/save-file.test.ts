import { afterEach, expect, it, vi } from 'vitest'

import { saveFile } from '../save-file'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('downloads the blob under its name and revokes the URL afterwards', () => {
  vi.useFakeTimers()
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:poster')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const clicked: HTMLAnchorElement[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    clicked.push(this)
  })

  const blob = new Blob(['png'], { type: 'image/png' })
  saveFile(blob, 'clippingkk-2026.png')

  expect(create).toHaveBeenCalledWith(blob)
  expect(clicked).toHaveLength(1)
  expect(clicked[0].download).toBe('clippingkk-2026.png')
  expect(clicked[0].getAttribute('href')).toBe('blob:poster')
  expect(clicked[0].isConnected).toBe(false)
  // Revoking in the same task would cancel the download in Safari.
  expect(revoke).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledWith('blob:poster')
})
