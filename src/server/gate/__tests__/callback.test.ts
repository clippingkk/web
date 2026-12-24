// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  attempt: null as null | {
    verifier: string
    nonce: string
    browser: string
    next: string
  },
  exchange: vi.fn(),
  verify: vi.fn(),
  user: vi.fn(),
  session: vi.fn(),
}))
vi.mock('../../http', () => ({ route: (handler: unknown) => handler }))
vi.mock('../../redis', () => ({
  getRedis: async () => ({
    eval: async (
      _script: string,
      { arguments: args }: { arguments: string[] }
    ) => {
      if (mocks.attempt?.browser !== args[0]) return null
      const result = JSON.stringify(mocks.attempt)
      mocks.attempt = null
      return result
    },
  }),
}))
vi.mock('../config', () => ({
  gateConfig: () => ({ appOrigin: 'https://clippingkk.example' }),
}))
vi.mock('../oidc', () => ({ exchangeCode: mocks.exchange }))
vi.mock('../verify', () => ({ verifyIdToken: mocks.verify }))
vi.mock('../user', () => ({
  ensureLocalUser: mocks.user,
}))
vi.mock('../session', () => ({
  createSession: mocks.session,
  destroySession: vi.fn(async () => undefined),
  SESSION_TTL: 3600,
}))
import { GET } from '@/app/api/auth/callback/route'
beforeEach(() => {
  mocks.attempt = {
    verifier: 'verifier',
    nonce: 'nonce',
    browser: 'browser',
    next: '/dash/42/home',
  }
  mocks.exchange.mockClear()
  mocks.exchange.mockResolvedValue({
    idToken: 'id',
    accessToken: 'secret',
    refreshToken: 'refresh-secret',
    expiresIn: 600,
  })
  mocks.verify.mockResolvedValue({ gateUserId: 'gate' })
  mocks.user.mockResolvedValue({ id: 42 })
  mocks.session.mockResolvedValue({ id: 'opaque-session' })
})
const request = (browser = 'browser') =>
  new Request(
    `https://clippingkk.example/api/auth/callback?state=${'a'.repeat(43)}&code=code`,
    { headers: { cookie: `ck-oidc=${browser}` } }
  )
it('consumes the browser-bound login once and never sends Gate tokens to the browser', async () => {
  const response = await GET(request())
  expect(response.headers.get('location')).toBe(
    'https://clippingkk.example/dash/42/home'
  )
  expect(response.headers.get('set-cookie')).toContain('HttpOnly')
  expect(response.headers.get('set-cookie')).not.toContain('secret')
  await GET(request())
  expect(mocks.exchange).toHaveBeenCalledTimes(1)
})
it('does not exchange codes or consume state from another browser', async () => {
  const response = await GET(request('wrong-browser'))
  expect(response.headers.get('location')).toContain('/auth?error=')
  expect(mocks.exchange).not.toHaveBeenCalled()
  expect(mocks.attempt).not.toBeNull()
})
it('refuses expired login attempts before contacting Gate', async () => {
  mocks.attempt = null
  await GET(request())
  expect(mocks.exchange).not.toHaveBeenCalled()
})
const failed = (query: string) =>
  new Request(
    `https://clippingkk.example/api/auth/callback?state=${'a'.repeat(43)}&${query}`,
    { headers: { cookie: 'ck-oidc=browser' } }
  )
it.each([
  ['error=access_denied', 'SIGN_IN_CANCELLED'],
  ['error=invalid_scope', 'LOGIN_FAILED'],
])(
  'answers %s with %s and keeps where the reader was going',
  async (query, code) => {
    const location = new URL(
      (await GET(failed(query))).headers.get('location')!
    )
    expect(location.pathname).toBe('/auth')
    expect(location.searchParams.get('error')).toBe(code)
    expect(location.searchParams.get('next')).toBe('/dash/42/home')
    expect(mocks.exchange).not.toHaveBeenCalled()
  }
)
it('keeps the destination when the account is refused, and drops a foreign one', async () => {
  const { ApiError } = await import('@/server/errors')
  const refusal = new ApiError('Verify', 403, 'EMAIL_VERIFICATION_REQUIRED')
  mocks.user.mockRejectedValue(refusal)
  expect((await GET(request())).headers.get('location')).toBe(
    'https://clippingkk.example/auth?error=EMAIL_VERIFICATION_REQUIRED&next=%2Fdash%2F42%2Fhome'
  )
  mocks.attempt = {
    verifier: 'v',
    nonce: 'n',
    browser: 'browser',
    next: '//evil.test',
  }
  expect((await GET(request())).headers.get('location')).toBe(
    'https://clippingkk.example/auth?error=EMAIL_VERIFICATION_REQUIRED'
  )
})
