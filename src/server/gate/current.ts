import { cookies } from 'next/headers'
import { cache } from 'react'

import { readNativeSession } from './native'
import { NATIVE_COOKIE, SESSION_COOKIE } from './security'
import { readSession } from './session'
/**
 * The browser session, or the iOS app's session when the page was opened in
 * its in-app browser (see NATIVE_COOKIE).
 */
export const currentSession = cache(async () => {
  const jar = await cookies()
  return (
    (await readSession(jar.get(SESSION_COOKIE)?.value ?? '')) ??
    (await readNativeSession(jar.get(NATIVE_COOKIE)?.value ?? ''))
  )
})
export async function currentUserId() {
  return (await currentSession())?.localUserId
}
