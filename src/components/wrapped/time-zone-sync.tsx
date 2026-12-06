'use client'

import Cookies from 'js-cookie'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

import { STORAGE_TZ_KEY } from '@/constants/storage'

/**
 * The server counts days in the time zone it was told about. When that is
 * not the reader's, remember theirs and ask for the page again, once.
 */
function TimeZoneSync({ timeZone }: { timeZone: string }) {
  const router = useRouter()
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!local || local === timeZone) return
    if (Cookies.get(STORAGE_TZ_KEY) === local) return
    Cookies.set(STORAGE_TZ_KEY, local, { expires: 365, sameSite: 'lax' })
    router.refresh()
  }, [router, timeZone])
  return null
}

export default TimeZoneSync
