import 'lxgw-wenkai-webfont/lxgwwenkai-regular.css'
import 'lxgw-wenkai-webfont/lxgwwenkai-bold.css'
import '../styles/global.css'
import '../styles/tailwind.css'
import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import type React from 'react'
import { Suspense } from 'react'

import AppToaster from '@/components/app-toaster'
import I18nRoot from '@/i18n/root'
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  TWITTER_HANDLE,
} from '@/lib/seo'
import { bootScript, SERVER_THEME, THEME_COLORS } from '@/lib/theme'
import { cn } from '@/lib/utils'

import { literata, literataItalic } from './fonts'
import Loading from './loading'
import ClientOnlyProviders from './providers'

type LayoutProps = {
  children: React.ReactNode
}

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: THEME_COLORS.dark },
  ],
}

const DESCRIPTION =
  'ClippingKK turns your Kindle and WeRead highlights into a quiet library of the passages you loved: easy to revisit, private by choice, and yours to share.'

/**
 * Defaults for every page; pages set their own through pageMetadata()
 * (src/lib/metadata.ts, docs/seo.md). Icons, the web manifest and the site's
 * social card come from the file conventions next to this layout.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'ClippingKK',
    'Kindle highlights',
    'Kindle clippings',
    'WeRead',
    'reading notes',
    'book quotes',
    'Kindle 书摘',
    '读书笔记',
    '微信读书',
  ],
  authors: [{ name: 'AnnatarHe' }],
  creator: 'AnnatarHe',
  publisher: SITE_NAME,
  category: 'books',
  formatDetection: { telephone: false, email: false, address: false },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: DESCRIPTION,
    locale: 'en_US',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    site: TWITTER_HANDLE,
    creator: TWITTER_HANDLE,
  },
  appleWebApp: { title: SITE_NAME, statusBarStyle: 'default' },
}

function Layout(props: LayoutProps) {
  return (
    <html
      lang="en"
      className={cn(
        literata.variable,
        literataItalic.variable,
        SERVER_THEME === 'dark' && 'dark'
      )}
      data-theme={SERVER_THEME}
      suppressHydrationWarning
    >
      <head>
        {/* applies the stored theme and language before first paint */}
        <script dangerouslySetInnerHTML={{ __html: bootScript() }} />
      </head>
      <body className="bg-lake-canvas text-lake-fg font-sans">
        <Script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token": "2cea4dd03c8441d5a8d4f9499b303cb6"}'
        />
        <Suspense fallback={<Loading />}>
          <ClientOnlyProviders>
            <I18nRoot>
              {props.children}
              <AppToaster />
            </I18nRoot>
            <div data-st-role="modal" />
            <div data-st-role="sheet" />
            <div data-st-role="popover" />
            <div data-st-role="tooltip" />
            <div data-id="modal" />
          </ClientOnlyProviders>
        </Suspense>
      </body>
    </html>
  )
}

export default Layout
