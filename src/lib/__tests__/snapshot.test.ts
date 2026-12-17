import { beforeEach, expect, it, vi } from 'vitest'

import { snapshotPng } from '../snapshot'

const mocks = vi.hoisted(() => ({ snapdom: vi.fn(), toBlob: vi.fn() }))
vi.mock('@zumer/snapdom', () => ({ snapdom: mocks.snapdom }))

beforeEach(() => {
  mocks.snapdom.mockReset()
  mocks.toBlob.mockReset()
  // An undecodable warm-up frame is skipped, not fatal.
  mocks.snapdom.mockResolvedValue({ url: 'data:,', toBlob: mocks.toBlob })
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValue(
    new Error('no decoder')
  )
})

it('captures with fonts inlined, the exclusions removed and the background', async () => {
  const png = new Blob(['png'], { type: 'image/png' })
  mocks.toBlob.mockResolvedValue(png)
  const node = document.createElement('section')

  const blob = await snapshotPng(node, {
    scale: 2,
    backgroundColor: 'rgb(255, 255, 255)',
    exclude: ['[data-export-ignore]'],
  })

  expect(blob).toBe(png)
  expect(mocks.snapdom).toHaveBeenCalledWith(node, {
    scale: 2,
    dpr: 1,
    embedFonts: true,
    backgroundColor: 'rgb(255, 255, 255)',
    exclude: ['[data-export-ignore]'],
    excludeMode: 'remove',
  })
  expect(mocks.toBlob).toHaveBeenCalledWith({ format: 'png' })
})

it('keeps a transparent background unless one is given', async () => {
  mocks.toBlob.mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
  await snapshotPng(document.createElement('div'), { scale: 3 })
  expect(mocks.snapdom.mock.calls[0][1]).toMatchObject({
    backgroundColor: null,
  })
})

it('refuses an empty or non-PNG result', async () => {
  mocks.toBlob.mockResolvedValue(new Blob([], { type: 'image/png' }))
  await expect(
    snapshotPng(document.createElement('div'), { scale: 1 })
  ).rejects.toThrow('Invalid PNG output')
  mocks.toBlob.mockResolvedValue(
    new Blob(['<svg/>'], { type: 'image/svg+xml' })
  )
  await expect(
    snapshotPng(document.createElement('div'), { scale: 1 })
  ).rejects.toThrow('Invalid PNG output')
})
