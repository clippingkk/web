import Button from '@annatarhe/lake-ui/button'
import NavbarContainer from '@annatarhe/lake-ui/navbar-container'
import Link from 'next/link'
import type React from 'react'
import { Suspense } from 'react'

import GlobalUpload from '@/components/uploads/global'
import { getTranslation } from '@/i18n'
import { getViewer } from '@/server/data/viewer'
import { dashHref } from '@/utils/profile.utils'

import AppFooter from './app-footer'
import Brand from './brand'
import SignInButton from './sign-in-button'

type MarketingShellProps = {
  children: React.ReactNode
}

async function MarketingNav() {
  const [viewer, { t }] = await Promise.all([
    getViewer(),
    getTranslation(undefined, 'common'),
  ])
  return (
    <>
      <nav aria-label={t('shell.nav.label')} className="flex items-center">
        <Link
          href="/about"
          className="rounded-lake-control text-lake-fg-muted hover:text-lake-fg focus-visible:ring-lake-ring px-2 py-1.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2"
        >
          {t('shell.nav.about')}
        </Link>
        <Link
          href="/pricing"
          className="rounded-lake-control text-lake-fg-muted hover:text-lake-fg focus-visible:ring-lake-ring px-2 py-1.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2"
        >
          {t('shell.footer.pricing')}
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {viewer ? (
          <Button
            size="sm"
            variant="primary"
            render={<Link href={dashHref(viewer.slug, 'home')} />}
          >
            {t('shell.openLibrary')}
          </Button>
        ) : (
          <SignInButton />
        )}
      </div>
    </>
  )
}

/** Signed-in readers can drop My Clippings.txt on public pages too. */
async function MarketingExtras() {
  const viewer = await getViewer()
  if (!viewer) return null
  return <GlobalUpload libraryHref={dashHref(viewer.slug, 'home')} />
}

/** Chrome for public pages: landing, pricing, payment, policy, reports. */
function MarketingShell({ children }: MarketingShellProps) {
  return (
    <div className="bg-lake-canvas text-lake-fg flex min-h-dvh flex-col">
      <NavbarContainer
        animated={false}
        // Named so a route change happens under a header that stays put (motion.css).
        className="border-lake-line bg-lake-canvas/85 shadow-none backdrop-blur-sm [view-transition-name:ck-header]"
        innerClassName="flex h-14 items-center gap-4 py-0 sm:gap-6"
      >
        <Brand href="/" />
        <Suspense fallback={null}>
          <MarketingNav />
        </Suspense>
      </NavbarContainer>
      <main id="main" className="app-main @container flex flex-1 flex-col">
        {children}
      </main>
      <Suspense fallback={null}>
        <AppFooter />
      </Suspense>
      <Suspense fallback={null}>
        <MarketingExtras />
      </Suspense>
    </div>
  )
}

export default MarketingShell
