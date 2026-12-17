import { NextResponse, type NextRequest } from 'next/server'

import { CK_PATH_HEADER } from '@/constants/headers'
import { chatHref, isChatId } from '@/lib/workspace'

/**
 * Forwards the page's own path to server components (see currentPath()) so a
 * redirect to sign-in can say where to come back to. It never redirects on
 * auth: that is decided by the verified session, not by anything readable
 * here. The one redirect is a URL's shape: conversations moved from `/?c=<id>`
 * to `/chat/<id>` (docs/workspace.md), and `/` never renders its page beside
 * the chat, so the move has to happen before it.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  const legacyChat = pathname === '/' ? searchParams.get('c') : null
  if (isChatId(legacyChat)) {
    const url = request.nextUrl.clone()
    url.pathname = chatHref(legacyChat.toLowerCase())
    url.search = ''
    return NextResponse.redirect(url, 308)
  }

  const headers = new Headers(request.headers)
  // `set`, not `append`: a client-supplied value must never survive.
  headers.set(
    CK_PATH_HEADER,
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  )
  return NextResponse.next({ request: { headers } })
}

export const config = {
  matcher: [
    // Pages only: skip API routes, Next internals and files with an extension.
    // Extensions are listed because legacy profile domains may contain a dot.
    '/((?!api(?:/|$)|_next/|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|txt|xml|json|webmanifest|js|mjs|css|map|woff2?|ttf|otf|mp4|webm|pdf)$).*)',
  ],
}
