import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ gateRequest: vi.fn() }))
vi.mock('@/server/gate/client', () => ({
  gateRequest: mocks.gateRequest,
  projectPath: () => '/projects/project',
}))
vi.mock('@/server/gate/authz', () => ({
  requireSubject: async (userId: number) => `subject-${userId}`,
}))
vi.mock('@/server/gate/config', () => ({
  gateConfig: () => ({
    apiKey: 'gate_sk_test',
    projectId: 'project',
    environmentId: '00000000-0000-4000-8000-000000000003',
    appOrigin: 'https://clippingkk.annatarhe.com',
  }),
}))
import { createCheckout } from '@/server/billing/gate'

beforeEach(() => {
  mocks.gateRequest.mockReset()
  mocks.gateRequest.mockResolvedValue({
    id: 'cs_1',
    url: 'https://checkout.test',
  })
})

it("turns on Stripe's promotion code field for every checkout", async () => {
  await createCheckout(7, 'ck-7-0123456789abcdef')
  const [path, init] = mocks.gateRequest.mock.calls[0]
  expect(path).toBe('/projects/project/billing/checkout')
  expect(init.headers).toEqual({ 'idempotency-key': 'ck-7-0123456789abcdef' })
  expect(JSON.parse(init.body)).toEqual({
    subjectId: 'subject-7',
    environmentId: '00000000-0000-4000-8000-000000000003',
    planKey: 'premium',
    successUrl:
      'https://clippingkk.annatarhe.com/payment/success?sessionId={CHECKOUT_SESSION_ID}',
    cancelUrl: 'https://clippingkk.annatarhe.com/payment/canceled',
    allowPromotionCodes: true,
  })
})
