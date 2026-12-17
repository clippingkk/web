// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { cacheLife, cacheTag } = vi.hoisted(() => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}))
vi.mock('next/cache', () => ({ cacheLife, cacheTag }))

const { createReactQueryClient } = await import('@/services/query-client')
const rq = { current: createReactQueryClient() }
vi.mock('@/services/ajax', () => ({ getReactQueryClient: () => rq.current }))

const { prefetchWenquBooks, wenquBook } = await import('../wenqu')

const book = (doubanId: number) => ({ doubanId, title: `book ${doubanId}` })

beforeEach(() => {
  rq.current = createReactQueryClient()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllGlobals())

describe('wenquBook', () => {
  it('keeps an answer for days', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ count: 1, books: [book(1234)] }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(wenquBook('1234')).resolves.toMatchObject({ doubanId: 1234 })
    expect(cacheTag).toHaveBeenCalledWith('wenqu')
    expect(cacheLife).toHaveBeenLastCalledWith('days')
    expect(fetchMock.mock.calls[0][0]).toContain('/books/search?dbId=1234')
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  it('returns null, kept briefly, when Wenqu is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('refused')))
    await expect(wenquBook('1234')).resolves.toBeNull()
    expect(cacheLife).toHaveBeenLastCalledWith('minutes')
  })

  it('does not ask Wenqu about an id it cannot know', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(wenquBook('12')).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('prefetchWenquBooks', () => {
  it('hydrates the chunks Wenqu answered and leaves the rest to the browser', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => String(1000 + i))
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            count: 10,
            books: ids.slice(0, 10).map(Number).map(book),
          })
        )
        .mockRejectedValueOnce(new Error('timeout'))
    )
    const { byId, state } = await prefetchWenquBooks(ids)
    expect(byId.size).toBe(10)
    expect(state.queries).toHaveLength(1)
    expect(state.queries[0].queryKey).toEqual([
      'wenqu',
      'books',
      'dbIds',
      ids.slice(0, 10),
    ])
  })
})
