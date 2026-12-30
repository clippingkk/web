// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { deploy, DeployError } from '../deploy-berth.mjs'

const journal = (...tags: string[]) =>
  JSON.stringify({ entries: tags.map((tag, when) => ({ tag, when })) })

const journals: Record<string, string> = {
  'v5.19.19': journal('0000_a', '0001_b'),
  'v5.19.20': journal('0000_a', '0001_b'),
  'v5.20.0': journal('0000_a', '0001_b', '0002_c'),
}
const releases = Object.keys(journals).reverse()
const digest = (tag: string) => `sha256:digest-of-${tag}`
const byTag = (tag: string) => `ghcr.io/clippingkk/web:${tag}`
const byDigest = (tag: string) => `ghcr.io/clippingkk/web@${digest(tag)}`

type Call = {
  method: string
  url: string
  authorization: string | null
  body?: unknown
}

/**
 * GitHub's identity endpoint, ghcr.io and Berth as far as the script uses them.
 * `statuses` is what each poll answers, and `image` what Berth runs.
 */
function fakeWorld(
  statuses: (string | number)[],
  { image = byTag('v5.19.19'), trusted = true, published = releases } = {}
) {
  const calls: Call[] = []
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status })

  const fetch = async (input: string, init: RequestInit = {}) => {
    const url = new URL(input)
    const method = init.method ?? 'GET'
    calls.push({
      method,
      url: input,
      authorization: new Headers(init.headers).get('authorization'),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    })
    if (url.host === 'github.test') return json({ value: 'github-jwt' })
    if (url.host === 'ghcr.io') {
      if (url.pathname === '/token') return json({ token: 'registry' })
      const tag = url.pathname.split('/').at(-1)!
      return published.includes(tag)
        ? new Response(null, {
            headers: { 'docker-content-digest': digest(tag) },
          })
        : new Response(null, { status: 404 })
    }
    if (url.pathname === '/api/v1/deploy-grants/github')
      return trusted
        ? json({ token: 'grant', expires_in: 900 }, 201)
        : json({ error: { code: 'forbidden', message: 'no trust' } }, 403)

    const path = url.pathname.replace('/api/v1/orgs/org_1', '')
    if (path === '/services/svc_1/deployments')
      return method === 'POST'
        ? json({ id: 'dep_1' }, 201)
        : json({ items: image ? [{ id: 'dep_0', image }] : [] })
    if (path === '/deployments/dep_1/cancel') return json({})
    const status = statuses.length > 1 ? statuses.shift() : statuses[0]
    if (typeof status === 'number')
      return json({ error: { code: 'unavailable', message: 'x' } }, status)
    return json({ deployment: { status } })
  }
  return { calls, fetch }
}

function run(
  world: ReturnType<typeof fakeWorld>,
  options: Record<string, unknown> = {}
) {
  return deploy({
    version: 'v5.19.20',
    config: {
      panel: 'https://berth.test',
      org: 'org_1',
      service: 'svc_1',
      environment: 'env_1',
      github: {
        idTokenUrl: 'https://github.test/token?api-version=2',
        idTokenRequestToken: 'request',
        actor: 'octocat',
        token: 'ghs_x',
      },
    },
    git: {
      journal: (tag: string) => journals[tag],
      commit: (tag: string) => `commit-of-${tag}`,
      releases: () => releases,
    },
    fetch: world.fetch as typeof globalThis.fetch,
    log: () => {},
    pollMs: 0,
    ...options,
  })
}

/** What changed something on Berth; signing in doesn't. */
const writes = (world: ReturnType<typeof fakeWorld>) =>
  world.calls
    .filter((call) => call.method === 'POST' && call.url.includes('/orgs/'))
    .map(({ url, body }) => ({ path: url.split('/org_1')[1], body }))

const deployment = (tag: string) => ({
  path: '/services/svc_1/deployments',
  body: {
    environment_id: 'env_1',
    mode: 'image',
    image: byDigest(tag),
    ref: `commit-of-${tag}`,
  },
})

describe('deploy-berth', () => {
  it('deploys the release by digest and waits until it is live', async () => {
    const world = fakeWorld(['queued', 'starting', 503, 'live'])
    await run(world)
    expect(writes(world)).toEqual([deployment('v5.19.20')])
  })

  it('signs in with the GitHub identity, and sends each token only where it belongs', async () => {
    const world = fakeWorld(['live'])
    await run(world)
    const [identity] = world.calls.filter((c) => c.url.includes('github.test'))
    expect(new URL(identity.url).searchParams.get('audience')).toBe(
      'berth-deploy:berth.test'
    )
    expect(identity.authorization).toBe('Bearer request')
    const [grant] = world.calls.filter((c) => c.url.includes('deploy-grants'))
    expect(grant).toMatchObject({
      authorization: 'Bearer github-jwt',
      body: { org_id: 'org_1', service_id: 'svc_1', environment_id: 'env_1' },
    })
    for (const call of world.calls.filter((c) => c.url.includes('/orgs/')))
      expect(call.authorization).toBe('Bearer grant')
  })

  it('says so when Berth does not trust the workflow', async () => {
    const world = fakeWorld(['live'], { trusted: false })
    await expect(run(world)).rejects.toThrow('Berth sign-in answered 403')
    expect(writes(world)).toEqual([])
  })

  it('refuses a release whose image is not on ghcr.io', async () => {
    const world = fakeWorld(['live'], { published: ['v5.19.19'] })
    await expect(run(world)).rejects.toThrow('not on ghcr.io')
    expect(writes(world)).toEqual([])
  })

  it('fails when the release does not start', async () => {
    const world = fakeWorld(['starting', 'failed'])
    await expect(run(world)).rejects.toThrow('ended as failed')
  })

  it('cancels a release that takes too long', async () => {
    const world = fakeWorld(['starting'])
    await expect(run(world, { timeoutMs: -1 })).rejects.toThrow('in time')
    expect(writes(world).map((call) => call.path)).toContain(
      '/deployments/dep_1/cancel'
    )
  })

  it.each([byTag('v5.19.19'), byDigest('v5.19.19')])(
    'stops with exit 3 before changing anything when there are migrations (%s)',
    async (image) => {
      const world = fakeWorld(['live'], { image })
      const error = await run(world, { version: 'v5.20.0' }).catch((e) => e)
      expect(error).toBeInstanceOf(DeployError)
      expect(error.exitCode).toBe(3)
      expect(error.message).toContain("v5.19.19 didn't have: 0002_c")
      expect(writes(world)).toEqual([])
    }
  )

  it('goes on once the migrations are applied', async () => {
    const world = fakeWorld(['live'])
    await run(world, { version: 'v5.20.0', migrated: true })
    expect(writes(world)).toEqual([deployment('v5.20.0')])
  })

  it('rolls back to an older release without asking about migrations', async () => {
    const world = fakeWorld(['live'], { image: byDigest('v5.20.0') })
    await run(world, { version: 'v5.19.19' })
    expect(writes(world)).toEqual([deployment('v5.19.19')])
  })

  it('changes nothing on a dry run', async () => {
    const world = fakeWorld(['live'])
    await run(world, { dryRun: true })
    expect(writes(world)).toEqual([])
  })

  it.each([
    byTag('latest'),
    'ghcr.io/clippingkk/web@sha256:unknown',
    'ghcr.io/other/app:v5.19.19',
    '',
  ])('refuses when Berth runs something else (%s)', async (image) => {
    const world = fakeWorld(['live'], { image })
    await expect(run(world)).rejects.toThrow('not a release')
    expect(writes(world)).toEqual([])
  })

  it('refuses a version that is not a release tag', async () => {
    const world = fakeWorld(['live'])
    await expect(run(world, { version: 'main' })).rejects.toThrow('must look')
    expect(world.calls).toEqual([])
  })
})
