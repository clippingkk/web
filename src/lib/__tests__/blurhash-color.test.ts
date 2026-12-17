import { describe, expect, it } from 'vitest'

import { blurhashColor } from '../blurhash-color'

describe('blurhashColor', () => {
  it('reads the average colour from the DC component', () => {
    // "00" header, then 0x3f5a45 in four base-83 digits
    const value = 0x3f5a45
    const chars =
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'
    const digits = [83 ** 3, 83 ** 2, 83, 1].map(
      (place) => chars[Math.floor(value / place) % 83]
    )
    expect(blurhashColor(`00${digits.join('')}fQ`)).toBe('rgb(63 90 69)')
  })

  it('gives up on anything that is not a blurhash', () => {
    expect(blurhashColor(null)).toBeNull()
    expect(blurhashColor('L')).toBeNull()
    expect(blurhashColor('00\u00e9\u00e9\u00e9\u00e9')).toBeNull()
    expect(blurhashColor('00~~~~')).toBeNull()
  })
})
