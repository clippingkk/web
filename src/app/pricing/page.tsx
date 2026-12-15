import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'

import { getTranslation } from '@/i18n'
import { pageMetadata } from '@/lib/metadata'
import { isPremiumAvailable } from '@/server/billing/availability'
import {
  activeProvider,
  billingState,
  type BillingProvider,
} from '@/server/billing/state'
import { getViewer } from '@/server/data/viewer'

import PricingContent from './content'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation(undefined, 'pricing')
  return pageMetadata({
    title: t('meta.title'),
    description: t('meta.description'),
    path: '/pricing',
  })
}

/** Where a Premium reader is billed, so we can send them to the right place. */
async function billingProvider(
  userId: number
): Promise<BillingProvider | null> {
  try {
    return activeProvider(await billingState(userId))
  } catch (error) {
    unstable_rethrow(error)
    console.error('pricing: could not load billing state', error)
    return null
  }
}

async function PricingPage() {
  const [viewer, premiumAvailable] = await Promise.all([
    getViewer(),
    isPremiumAvailable(),
  ])
  const provider = viewer?.isPremium ? await billingProvider(viewer.id) : null
  return (
    <PricingContent
      viewer={viewer}
      premiumAvailable={premiumAvailable}
      provider={provider}
    />
  )
}

export default PricingPage
