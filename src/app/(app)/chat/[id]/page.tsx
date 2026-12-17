import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { getTranslation } from '@/i18n'
import { authHref } from '@/lib/auth-href'
import { chatHref, isChatId } from '@/lib/workspace'
import { getViewer } from '@/server/data/viewer'

type ChatPageProps = {
  params: Promise<{ id: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation(undefined, 'chat')
  // A conversation is the reader's own: never indexed.
  return { title: t('meta.title'), robots: { index: false, follow: false } }
}

/**
 * One conversation's own URL (docs/workspace.md). The workspace around every
 * page holds the chat and reads the id from the path, so the page itself shows
 * nothing beside it. Signed out, the reader signs in and comes back here.
 */
async function ChatPage({ params }: ChatPageProps) {
  const { id } = await params
  if (!isChatId(id)) notFound()
  if (!(await getViewer())) redirect(authHref(chatHref(id.toLowerCase())))
  return null
}

export default ChatPage
