import { describe, expect, it } from 'vitest'

import { clampText, fitText, ogStrings, textEms } from '../og-kit'

describe('og strings', () => {
  it('interpolates and picks the plural', () => {
    const en = ogStrings('en')
    expect(en.t('highlightedBy', { name: 'Leo' })).toBe('Highlighted by Leo')
    expect(en.count('highlights', 1)).toEqual({ value: '1', noun: 'highlight' })
    expect(en.count('highlights', 1204)).toEqual({
      value: '1,204',
      noun: 'highlights',
    })
    expect(ogStrings('zhCN').count('books', 3)).toEqual({
      value: '3',
      noun: '本书',
    })
  })
})

describe('text fitting', () => {
  it('measures CJK wider than Latin', () => {
    expect(textEms('字字')).toBe(2)
    expect(textEms('ab')).toBeCloseTo(1.1)
  })

  it('uses the largest size that fits', () => {
    const box = { width: 1000, height: 290, lineHeight: 1.55 }
    expect(fitText('短句', box, [54, 48, 42]).size).toBe(54)
    expect(fitText('字'.repeat(80), box, [54, 48, 42, 34]).size).toBe(42)
  })

  it('cuts what cannot fit at the smallest size', () => {
    const box = { width: 1000, height: 290, lineHeight: 1.55 }
    const fit = fitText('字'.repeat(2000), box, [54, 30])
    expect(fit.size).toBe(30)
    expect(fit.text.endsWith('…')).toBe(true)
    expect(textEms(fit.text)).toBeLessThan(200)
  })

  it('clamps at a word when one is near', () => {
    expect(clampText('the quick brown fox jumps', 18)).toBe('the quick brown…')
  })
})
