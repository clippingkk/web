// @vitest-environment node
import { beforeEach, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  native: vi.fn(),
  cookie: vi.fn(),
}))
vi.mock('../gate/native', async (original) => ({
  ...(await original<typeof import('../gate/native')>()),
  readNativeSession: state.native,
}))
vi.mock('../gate/session', () => ({ readSession: state.cookie }))

import { optionalUserId } from '../auth'
import { resetServerEnvForTests } from '../env'

const token = `ck_ios_${'a'.repeat(43)}`
const request = (headers: Record<string, string>) =>
  new Request('https://clippingkk.example/api/v2/graphql', {
    method: 'POST',
    headers,
  })

beforeEach(() => {
  process.env.DATABASE_URL =
    'postgresql://postgres:admin@localhost:5432/clippingkk_test'
  process.env.REDIS_URL = 'redis://localhost:6379/15'
  // The iOS app must keep working once legacy credentials are switched off.
  process.env.LEGACY_AUTH_ENABLED = '0'
  resetServerEnvForTests()
  state.native.mockReset()
  state.cookie.mockReset()
})

test('resolves a native bearer to its local user with legacy auth disabled', async () => {
  state.native.mockResolvedValue({ localUserId: 42 })
  await expect(
    optionalUserId(request({ Authorization: `Bearer ${token}` }))
  ).resolves.toBe(42)
  expect(state.native).toHaveBeenCalledWith(token)
})

test('an ended native session is unauthorized rather than a legacy rejection', async () => {
  state.native.mockResolvedValue(null)
  await expect(
    optionalUserId(request({ Authorization: `Bearer ${token}` }))
  ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
})

test('a native credential wins over a cookie and never falls back to it', async () => {
  state.cookie.mockResolvedValue({ localUserId: 1 })
  const headers = {
    Authorization: `Bearer ${token}`,
    Cookie: `ck-session=${'b'.repeat(43)}`,
  }
  state.native.mockResolvedValue({ localUserId: 42 })
  await expect(optionalUserId(request(headers))).resolves.toBe(42)

  state.native.mockResolvedValue(null)
  await expect(optionalUserId(request(headers))).rejects.toMatchObject({
    status: 401,
  })
  expect(state.cookie).not.toHaveBeenCalled()
})

test('a refresh outage surfaces as 503 so the app keeps its credential', async () => {
  state.native.mockRejectedValue(
    Object.assign(new Error('Gate is temporarily unavailable.'), {
      status: 503,
    })
  )
  await expect(
    optionalUserId(request({ Authorization: `Bearer ${token}` }))
  ).rejects.toMatchObject({ status: 503 })
})

test('an ended browser session reads as signed out instead of failing', async () => {
  state.cookie.mockResolvedValue(null)
  const stale = new Request('https://clippingkk.example/square', {
    headers: { Cookie: `ck-session=${'c'.repeat(43)}` },
  })
  await expect(optionalUserId(stale)).resolves.toBe(0)
})

test('a live browser session resolves to its reader', async () => {
  state.cookie.mockResolvedValue({ localUserId: 7 })
  const live = new Request('https://clippingkk.example/square', {
    headers: { Cookie: `ck-session=${'c'.repeat(43)}` },
  })
  await expect(optionalUserId(live)).resolves.toBe(7)
})

// The iOS app opens web pages in its own browser with the credential as a
// `ck-native` cookie, so they render signed in.
test('the native credential as a cookie signs the in-app browser in', async () => {
  state.native.mockResolvedValue({ localUserId: 42 })
  const page = new Request('https://clippingkk.example/report/wrapped/2026', {
    headers: { Cookie: `ck-tz=Asia/Shanghai; ck-native=${token}` },
  })
  await expect(optionalUserId(page)).resolves.toBe(42)
  expect(state.native).toHaveBeenCalledWith(token)
  expect(state.cookie).not.toHaveBeenCalled()
})

test('an ended native cookie reads as signed out, like a browser session', async () => {
  state.native.mockResolvedValue(null)
  const page = new Request('https://clippingkk.example/report/wrapped/2026', {
    headers: { Cookie: `ck-native=${token}` },
  })
  await expect(optionalUserId(page)).resolves.toBe(0)
})

test('a live browser session is used before the native cookie', async () => {
  state.cookie.mockResolvedValue({ localUserId: 7 })
  state.native.mockResolvedValue({ localUserId: 42 })
  const page = new Request('https://clippingkk.example/square', {
    headers: { Cookie: `ck-session=${'c'.repeat(43)}; ck-native=${token}` },
  })
  await expect(optionalUserId(page)).resolves.toBe(7)
  expect(state.native).not.toHaveBeenCalled()
})

test('a write carrying the native cookie must come from our own origin', async () => {
  state.native.mockResolvedValue({ localUserId: 42 })
  await expect(
    optionalUserId(
      request({
        Cookie: `ck-native=${token}`,
        Origin: 'https://evil.example',
      })
    )
  ).rejects.toMatchObject({ status: 403 })
  expect(state.native).not.toHaveBeenCalled()
})
