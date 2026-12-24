import { cleanup, render, screen } from '@testing-library/react'
import type React from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { SUPPORT_EMAIL } from '@/constants/config'
import en from '@/locales/en/auth.json'
import { ApiError } from '@/server/errors'

const mocks = vi.hoisted(() => ({ session: vi.fn(), redirect: vi.fn() }))
vi.mock('@/server/gate/current', () => ({ currentSession: mocks.session }))
vi.mock('@/server/gate/config', () => ({
  gateConfig: () => ({
    baseUrl: 'https://gate.example',
    appOrigin: 'https://clippingkk.example',
  }),
}))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
// getTranslation reads the language cookie; no cookie means English.
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@annatarhe/lake-ui/button', () => ({
  buttonStyles: () => 'button',
}))
vi.mock('@annatarhe/lake-ui/card', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <section>{children}</section>
  ),
}))
vi.mock('@annatarhe/lake-ui/skeleton', () => ({
  default: () => <span />,
}))

import AuthContent from './AuthContent'
import AuthPage from './page'

beforeEach(() => {
  mocks.session.mockReset().mockResolvedValue(null)
  mocks.redirect.mockReset().mockImplementation(() => {
    throw new Error('NEXT_REDIRECT')
  })
})
afterEach(cleanup)

it('renders the welcome shell and accessible fallback while request data is pending', async () => {
  const html = renderToString(
    await AuthPage({ searchParams: new Promise(() => {}) })
  )
  expect(html).toContain(en.page.title)
  expect(html).toContain(en.card.loading)
  expect(html).toContain('<output')
  expect(mocks.session).not.toHaveBeenCalled()
})

it('renders signed-out actions and preserves encoded next forwarding', async () => {
  const next = '/dash/42/home?filter=books&sort=newest'
  render(await AuthContent({ searchParams: Promise.resolve({ next }) }))
  expect(
    screen
      .getByRole('link', { name: 'Continue with Gate' })
      .getAttribute('href')
  ).toBe(`/api/auth/login?next=${encodeURIComponent(next)}`)
  expect(
    screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')
  ).toBe(`/api/auth/login?mode=signup&next=${encodeURIComponent(next)}`)
  expect(
    screen
      .getByRole('link', { name: 'Manage your Gate account' })
      .getAttribute('href')
  ).toBe('https://gate.example/account')
  expect(
    screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')
  ).toBe(`mailto:${SUPPORT_EMAIL}`)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('uses the login endpoint without a query when next is absent', async () => {
  render(await AuthContent({ searchParams: Promise.resolve({}) }))
  expect(
    screen
      .getByRole('link', { name: 'Continue with Gate' })
      .getAttribute('href')
  ).toBe('/api/auth/login')
})

it('redirects authenticated users to their dashboard', async () => {
  mocks.session.mockResolvedValue({ localUserId: 42 })
  await expect(
    AuthContent({ searchParams: Promise.resolve({}) })
  ).rejects.toThrow('NEXT_REDIRECT')
  expect(mocks.redirect).toHaveBeenCalledWith('/dash/42/home')
})

it('sends a signed-in reader to a safe next instead of the dashboard', async () => {
  mocks.session.mockResolvedValue({ localUserId: 42 })
  const next = '/dash/annatarhe/clippings/7?iac=0#comments'
  await expect(
    AuthContent({ searchParams: Promise.resolve({ next }) })
  ).rejects.toThrow('NEXT_REDIRECT')
  expect(mocks.redirect).toHaveBeenCalledWith(next)
})

it.each([
  'https://evil.test/dash',
  '//evil.test',
  '/\\evil.test',
  '/auth?next=/dash/1/home',
  '/api/auth/logout',
])('ignores an unsafe next (%s) for a signed-in reader', async (next) => {
  mocks.session.mockResolvedValue({ localUserId: 42 })
  await expect(
    AuthContent({ searchParams: Promise.resolve({ next }) })
  ).rejects.toThrow('NEXT_REDIRECT')
  expect(mocks.redirect).toHaveBeenCalledWith('/dash/42/home')
})

it.each([
  [
    'EMAIL_VERIFICATION_REQUIRED',
    'Your email is not verified yet. Open the link Evonia emailed you, then continue. You can get a new link from “Manage your Gate account”.',
  ],
  [
    'SIGN_IN_CANCELLED',
    'Sign-in was cancelled. Continue whenever you are ready.',
  ],
  [
    'FORBIDDEN',
    'Your ClippingKK access has been removed. Contact support to restore access.',
  ],
  [
    'ACCOUNT_RECOVERY_REQUIRED',
    'We could not safely link your existing account. Contact support to recover your clippings.',
  ],
  ['BAD_REQUEST', 'Your sign-in link expired. Please start again.'],
  [
    'LOGIN_FAILED',
    'We could not complete sign-in with Gate. Please try again in a moment.',
  ],
  [
    'GATE_NOT_CONFIGURED',
    'ClippingKK sign-in is not configured correctly. Please try again later.',
  ],
  ['UNKNOWN', 'Sign-in could not be completed. Please try again.'],
])('shows %s even with a valid session', async (error, message) => {
  mocks.session.mockResolvedValue({ localUserId: 42 })
  render(await AuthContent({ searchParams: Promise.resolve({ error }) }))
  expect(screen.getByRole('alert').textContent).toBe(message)
  expect(mocks.redirect).not.toHaveBeenCalled()
})

it.each([401, 403])(
  'turns a %s session error into a recoverable alert',
  async (status) => {
    mocks.session.mockRejectedValue(new ApiError('denied', status, 'FORBIDDEN'))
    const params = Object.freeze({})
    render(await AuthContent({ searchParams: Promise.resolve(params) }))
    expect(screen.getByRole('alert').textContent).toContain(
      'access has been removed'
    )
  }
)

it('preserves the query error over the session error', async () => {
  mocks.session.mockRejectedValue(new ApiError('denied', 403, 'FORBIDDEN'))
  render(
    await AuthContent({
      searchParams: Promise.resolve({ error: 'EMAIL_VERIFICATION_REQUIRED' }),
    })
  )
  expect(screen.getByRole('alert').textContent).toContain('not verified yet')
})

it.each([new Error('offline'), new ApiError('unavailable', 503)])(
  'propagates unexpected session failures',
  async (error) => {
    mocks.session.mockRejectedValue(error)
    await expect(
      AuthContent({ searchParams: Promise.resolve({}) })
    ).rejects.toBe(error)
  }
)
