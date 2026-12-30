import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { render } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import * as icons from '../index'

const css = readFileSync(join(process.cwd(), 'src/styles/icons.css'), 'utf8')
const all = Object.entries(icons)

describe('icons', () => {
  test('there are 24, each with a name of its own and a band', () => {
    const names = all.map(([, Icon]) => {
      const { container } = render(<Icon className="size-4" />)
      const svg = container.querySelector('svg')
      expect(svg?.querySelector('.ck-band')).not.toBeNull()
      expect(svg?.getAttribute('aria-hidden')).toBe('true')
      expect(svg?.classList.contains('size-4')).toBe(true)
      return svg?.getAttribute('data-icon')
    })
    expect(new Set(names).size).toBe(24)
  })

  test('every icon has motion in icons.css, and none is left over there', () => {
    const drawn = all.map(([, Icon]) =>
      render(<Icon />)
        .container.querySelector('svg')
        ?.getAttribute('data-icon')
    )
    const styled = new Set(
      [...css.matchAll(/data-icon='([a-z]+)'/g)].map((match) => match[1])
    )
    expect([...styled].sort()).toEqual([...drawn].sort())
  })

  test('a label makes an icon speak', () => {
    const { getByRole } = render(<icons.LockIcon aria-label="Only me" />)
    expect(getByRole('img', { name: 'Only me' })).toBeTruthy()
  })

  test('the second state is on the svg', () => {
    const { container, rerender } = render(<icons.CopyIcon />)
    const svg = container.querySelector('svg')
    expect(svg?.hasAttribute('data-on')).toBe(false)
    rerender(<icons.CopyIcon done />)
    expect(svg?.hasAttribute('data-on')).toBe(true)
  })
})
