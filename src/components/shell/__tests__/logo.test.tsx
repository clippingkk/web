import { render } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import { drawnTo, leanToward } from '../live-logo'
import LogoMark from '../logo-mark'
import { bandBetween, LOGO_BAND } from '../logo-shapes'

describe('LogoMark', () => {
  test('progress wins over the state and stays between 0 and 1', () => {
    const { container } = render(<LogoMark state="working" progress={1.4} />)
    const svg = container.querySelector('svg')
    expect(svg?.dataset.state).toBe('progress')
    expect(svg?.style.getPropertyValue('--ck-logo-progress')).toBe('1')
  })

  test('two marks on a page do not share a mask', () => {
    const { container } = render(
      <>
        <LogoMark />
        <LogoMark />
      </>
    )
    const [first, second] = [...container.querySelectorAll('mask')]
    expect(first?.id).not.toBe(second?.id)
  })
})

describe('the live logo', () => {
  test('a corner leans toward a near pointer and ignores a far one', () => {
    const corner = LOGO_BAND[1]
    const near = leanToward(corner, [corner[0] + 100, corner[1] - 100])
    expect(near[0]).toBeGreaterThan(corner[0] + 10)
    expect(near[1]).toBeLessThan(corner[1] - 10)
    const far = leanToward(corner, [corner[0] + 4000, corner[1]])
    expect(far[0]).toBeCloseTo(corner[0])
    expect(leanToward(corner, corner)).toEqual(corner)
  })

  test('dragging draws the band from its left end', () => {
    expect(drawnTo(-500)).toBe(0.02)
    expect(drawnTo(510)).toBeCloseTo(0.5)
    expect(drawnTo(5000)).toBe(1.04)
    expect(bandBetween(0, 1)).toEqual(LOGO_BAND)
    expect(bandBetween(0, 0.5)[0]).toEqual(LOGO_BAND[0])
  })
})
