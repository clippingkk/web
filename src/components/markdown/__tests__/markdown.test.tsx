import { render, screen } from '@testing-library/react'
import { prerender } from 'react-dom/static'
import { describe, expect, it } from 'vitest'

import Markdown from '../markdown'

async function html(node: React.ReactNode) {
  const { prelude } = await prerender(node)
  return new Response(prelude).text()
}

describe('Markdown', () => {
  it('shows the text as written until the renderer arrives', async () => {
    render(<Markdown text="**bold** words" />)
    expect(screen.getByText('**bold** words')).toBeTruthy()
    const strong = await screen.findByText('bold')
    expect(strong.tagName).toBe('STRONG')
  })

  it('server-renders the formatted Markdown, not the fallback', async () => {
    const out = await html(<Markdown text={'A *quiet* line'} />)
    expect(out).toContain('<em class="italic">quiet</em>')
    expect(out).not.toContain('*quiet*')
  })

  it('leaves out disallowed elements but keeps their text', async () => {
    const out = await html(
      <Markdown
        text={
          '![cover](https://example.com/a.png) and [a link](https://example.com)'
        }
        disallowedElements={['img']}
      />
    )
    expect(out).not.toContain('<img')
    expect(out).toContain('href="https://example.com/"')
  })
})
