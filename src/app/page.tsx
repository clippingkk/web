import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'

import ChatApp from '@/components/ai-chat/chat-app'
import GuestHome from '@/components/ai-chat/guest-home'
import {
  dealShowcase,
  showcaseItems,
  type ShowcaseItem,
} from '@/components/ai-chat/showcase-data'
import Page from '@/components/layout/page'
import MarketingShell from '@/components/shell/marketing-shell'
import { PublicDataDocument } from '@/gql/graphql'
import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { serverQuery } from '@/server/data/query'
import { getViewer } from '@/server/data/viewer'
import { prefetchWenquBooks } from '@/server/data/wenqu'

/** Fetched once; the showcase deals what it can use into its columns. */
const PUBLIC_LIMIT = 36
const SHOWCASE_COLUMNS = 4

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation(undefined, 'chat')
  return pageMetadata({
    title: t('meta.title'),
    description: t('meta.description'),
    path: '/',
  })
}

/** The cards under the composer. The page works without them. */
async function loadShowcase(): Promise<ShowcaseItem[][]> {
  try {
    const { public: data } = await serverQuery(PublicDataDocument, {
      limit: PUBLIC_LIMIT,
    })
    const { byId } = await prefetchWenquBooks([
      ...data.clippings.map((c) => c.bookID),
      ...data.books.map((b) => b.doubanId),
    ])
    return dealShowcase(showcaseItems(data, byId), SHOWCASE_COLUMNS)
  } catch (error) {
    unstable_rethrow(error)
    console.error('home: showcase unavailable', error)
    return []
  }
}

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * The front door is a chat (docs/ai-chat.md). Signed in, it is the reader's
 * conversations, full screen; signed out, a composer whose question waits on
 * this device until the reader signs in. The old landing page is /about.
 */
async function HomePage({ searchParams }: HomePageProps) {
  const viewer = await getViewer()
  if (viewer) {
    const params = await searchParams
    const c = typeof params.c === 'string' ? params.c : null
    return (
      <ChatApp
        viewer={{
          id: viewer.id,
          name: viewer.name,
          avatar: viewer.avatar,
          slug: viewer.slug,
          isPremium: viewer.isPremium,
          isAdmin: viewer.isAdmin,
        }}
        conversationId={c}
        hasPendingAsk={params.ask === '1'}
      />
    )
  }

  const stacks = await loadShowcase()
  return (
    <MarketingShell>
      <Page width="wide" className="md:py-16">
        <GuestHome stacks={stacks} />
      </Page>
    </MarketingShell>
  )
}

export default HomePage
