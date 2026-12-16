import { receiveGateWebhook } from '@/server/billing/gate-webhooks'
import { route } from '@/server/http'

export const POST = route(receiveGateWebhook, 'billing.gate_webhook')
