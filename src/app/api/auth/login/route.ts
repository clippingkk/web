import { NextResponse } from 'next/server'

import {
  createPkcePair,
  LOGIN_TTL,
  randomToken,
  buildAuthorizationUrl,
} from '@/server/gate/oidc'
import { cookie, safeNext } from '@/server/gate/security'
import { route } from '@/server/http'
import { cacheSet } from '@/server/redis'
export const GET = route(async (request) => {
  const params = new URL(request.url).searchParams
  const { verifier, challenge } = createPkcePair()
  const state = randomToken(),
    nonce = randomToken(),
    browser = randomToken()
  await cacheSet(
    `ck:oidc:${state}`,
    {
      verifier,
      nonce,
      browser,
      next: safeNext(params.get('next')),
    },
    LOGIN_TTL
  )
  const response = NextResponse.redirect(
    buildAuthorizationUrl({
      state,
      nonce,
      challenge,
      signup: params.get('mode') === 'signup',
    })
  )
  response.headers.append('Set-Cookie', cookie('ck-oidc', browser, LOGIN_TTL))
  response.headers.set('Cache-Control', 'no-store')
  return response
}, 'auth.gate.login')
