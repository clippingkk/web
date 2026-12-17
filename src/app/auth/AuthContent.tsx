import type { Route } from 'next'
import { redirect } from 'next/navigation'

import { getTranslation } from '@/i18n'
import { ApiError } from '@/server/errors'
import { gateConfig } from '@/server/gate/config'
import { currentSession } from '@/server/gate/current'
import { safeNext } from '@/server/gate/security'

import AuthCard from './AuthCard'

export type AuthPageProps = {
  searchParams: Promise<{ error?: string; next?: string }>
}

export default async function AuthContent({ searchParams }: AuthPageProps) {
  const params = await searchParams
  const { session, error: sessionError } = await currentSession().then(
    (session) => ({ session, error: undefined }),
    (error) => {
      if (error instanceof ApiError && [401, 403].includes(error.status))
        return { session: null, error: error.code }
      throw error
    }
  )
  const authError = params.error ?? sessionError
  // Already signed in: go where the link wanted to take them, which is how a
  // page that bounced a signed-out reader here gets them back after sign-in in
  // another tab. safeNext() refuses foreign origins and /auth itself.
  if (session && !authError)
    redirect(
      (safeNext(params.next ?? null) ??
        `/dash/${session.localUserId}/home`) as Route
    )
  const { t } = await getTranslation(undefined, 'auth')
  return (
    <AuthCard
      t={t}
      error={authError}
      next={params.next}
      accountUrl={`${gateConfig().baseUrl}/account`}
    />
  )
}
