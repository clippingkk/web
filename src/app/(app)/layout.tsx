import { cookies } from 'next/headers'
import type React from 'react'
import { Suspense } from 'react'

import Workspace from '@/components/workspace/workspace'
import { parseLayout, WORKSPACE_COOKIE } from '@/lib/workspace'
import { getViewer } from '@/server/data/viewer'

import Loading from '../loading'

type LayoutProps = {
  children: React.ReactNode
}

/**
 * Signed in, `/` and every `/dash` page share one workspace: the menu, the
 * chat, and the page itself in the panel beside it (docs/workspace.md).
 * Signed out, each page keeps its own shell.
 */
async function AppFrame({ children }: LayoutProps) {
  const viewer = await getViewer()
  if (!viewer) return children

  const layout = parseLayout((await cookies()).get(WORKSPACE_COOKIE)?.value)
  return (
    <Workspace
      viewer={{
        id: viewer.id,
        name: viewer.name,
        avatar: viewer.avatar,
        slug: viewer.slug,
        isPremium: viewer.isPremium,
        isAdmin: viewer.isAdmin,
      }}
      initialLayout={layout}
    >
      {children}
    </Workspace>
  )
}

/** The session lookup streams, as the rest of the app's does. */
function AppLayout({ children }: LayoutProps) {
  return (
    <Suspense fallback={<Loading />}>
      <AppFrame>{children}</AppFrame>
    </Suspense>
  )
}

export default AppLayout
