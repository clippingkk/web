import { unstable_rethrow } from 'next/navigation'
import { connection } from 'next/server'

import { listPlans } from '@/server/billing/gate'
import { gateConfig } from '@/server/gate/config'

/**
 * Checkout is offered only when Gate lists an active plan with key `premium`.
 * There is no pause flag in this repo. This is false when `GATE_API_KEY` is
 * unset, when listing plans fails (a Gate outage shows the paused copy
 * instead of failing the page), or when that plan is missing or inactive.
 * Turn purchases back on by activating the plan in Gate. Administrators can
 * see which of those it is at `GET /api/billing/diagnostics`.
 */
export async function isPremiumAvailable() {
  // Plans are live data, and Gate config needs the server env, which a build
  // doesn't have: never prerender this.
  await connection()
  if (!gateConfig().apiKey) return false
  try {
    const plans = await listPlans()
    return plans.some((plan) => plan.key === 'premium' && plan.active)
  } catch (error) {
    unstable_rethrow(error)
    console.error('pricing: could not list Gate plans', error)
    return false
  }
}
