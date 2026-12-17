import { toast } from 'react-hot-toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CommandSearchDocument } from '@/gql/graphql'
import {
  GraphQLRequestError,
  graphqlErrorKind,
  graphqlRequest,
  isRateLimited,
} from '@/services/graphql-client'

const mocks = vi.hoisted(() => ({ logout: vi.fn() }))

vi.mock('react-hot-toast', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/utils/profile', () => ({ default: { onLogout: mocks.logout } }))

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const variables = { query: 'dune', withMine: true }

describe('graphqlRequest', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    mocks.logout.mockClear()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('posts the printed operation and returns its data', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(reply({ data: { community: { clippings: [] } } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      graphqlRequest(CommandSearchDocument, variables)
    ).resolves.toEqual({ community: { clippings: [] } })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/v2/graphql')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(new Headers(init.headers).get('X-Accept-Language')).toBe('en')
    const body = JSON.parse(String(init.body))
    expect(body.operationName).toBe('commandSearch')
    expect(body.variables).toEqual(variables)
    expect(body.query).toMatch(/^query commandSearch\(/)
  })

  it('throws resolver errors and shows the first one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        reply(
          {
            data: null,
            errors: [
              {
                message: 'Slow down',
                extensions: { code: 'TOO_MANY', http: { status: 429 } },
              },
            ],
          },
          429
        )
      )
    )

    const error = await graphqlRequest(CommandSearchDocument, variables).catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(GraphQLRequestError)
    expect((error as Error).message).toBe('Slow down')
    expect(isRateLimited(error)).toBe(true)
    expect(toast.error).toHaveBeenCalledWith('Slow down')
  })

  it('stays quiet when the caller reports the failure itself', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(reply({ errors: [{ message: 'nope' }] }))
    )
    await expect(
      graphqlRequest(CommandSearchDocument, variables, { quiet: true })
    ).rejects.toThrow('nope')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('treats a lost session as unauthorized without a toast', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        reply(
          {
            errors: [
              { message: 'sign in', extensions: { code: 'UNAUTHORIZED' } },
            ],
          },
          401
        )
      )
    )
    const error = await graphqlRequest(CommandSearchDocument, variables).catch(
      (e: unknown) => e
    )
    expect(graphqlErrorKind(error)).toBe('unauthorized')
    expect(mocks.logout).toHaveBeenCalledOnce()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('reports a failed request with its status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Bad gateway', { status: 502 }))
    )
    const error = await graphqlRequest(CommandSearchDocument, variables).catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(GraphQLRequestError)
    expect((error as GraphQLRequestError).status).toBe(502)
    expect(graphqlErrorKind(error)).toBeNull()
    expect(toast.error).not.toHaveBeenCalled()

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    const offline = await graphqlRequest(
      CommandSearchDocument,
      variables
    ).catch((e: unknown) => e)
    expect((offline as GraphQLRequestError).status).toBe(0)
  })
})
