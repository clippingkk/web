import {
  cookie,
  cookieValue,
  NATIVE_COOKIE,
  SESSION_COOKIE,
  assertSameOrigin,
} from '@/server/gate/security'
import { destroySession } from '@/server/gate/session'
import { json, route } from '@/server/http'
export const POST = route(async (request) => {
  assertSameOrigin(request)
  await destroySession(cookieValue(request))
  const response = json({ redirectTo: '/' })
  // Signing out inside the iOS app's browser forgets the app's credential
  // there. The app's own session is the app's to end.
  for (const name of [
    SESSION_COOKIE,
    NATIVE_COOKIE,
    'ck-token',
    'ck-uid',
    'ck-oidc',
  ])
    response.headers.append('Set-Cookie', cookie(name, '', 0))
  return response
}, 'auth.gate.logout')
