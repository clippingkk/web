// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

const cacheSet = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('../../http', () => ({ route: (handler: unknown) => handler }))
vi.mock('../../redis', () => ({ cacheSet }))
vi.mock('../config', () => ({
  gateConfig: () => ({
    issuer: 'https://gate.test/api/auth',
    clientId: 'web-client',
    redirectUri: 'https://clippingkk.example/api/auth/callback',
    appOrigin: 'https://clippingkk.example',
    scopes: 'openid profile email offline_access',
  }),
}))

import { GET } from '@/app/api/auth/login/route'

beforeEach(() => cacheSet.mockClear())
const login = async (query = '') => {
  const response = await GET(
    new Request(`https://clippingkk.example/api/auth/login${query}`)
  )
  return {
    response,
    gate: new URL(response.headers.get('location')!).searchParams,
  }
}

it('asks Gate to verify the email and waits as long as its link works', async () => {
  const { response, gate } = await login('?next=%2Fpricing')
  expect(gate.get('email_verification')).toBe('required')
  expect(gate.has('screen_hint')).toBe(false)
  expect(response.headers.get('set-cookie')).toContain('Max-Age=3600')
  expect(cacheSet).toHaveBeenCalledWith(
    expect.stringMatching(/^ck:oidc:/),
    expect.objectContaining({ next: '/pricing' }),
    3600
  )
})

it('opens Gate on account creation only when asked to', async () => {
  expect((await login('?mode=signup')).gate.get('screen_hint')).toBe('signup')
  expect((await login('?mode=other')).gate.has('screen_hint')).toBe(false)
})
