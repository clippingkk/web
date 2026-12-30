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

type Call = { method: string; path: string; body?: unknown }

/** Berth's API as far as the script uses it; `statuses` is what each poll answers. */
function fakeBerth(statuses: (string | number)[], image = 'v5.19.19') {
  const calls: Call[] = []
  const service = { source: { image: `ghcr.io/clippingkk/web:${image}` } }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status })

  const fetch = async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1/orgs/org_1', '')
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path, body })
    if (path === '/services/svc_1') {
      if (method === 'PATCH') Object.assign(service.source, body.source)
      return json(service)
    }
    if (path === '/services/svc_1/deployments')
      return json({ id: 'dep_1' }, 201)
    if (path === '/deployments/dep_1/cancel') return json({})
    const status = statuses.length > 1 ? statuses.shift() : statuses[0]
    if (typeof status === 'number')
      return json({ error: { code: 'unavailable', message: 'x' } }, status)
    return json({ deployment: { status } })
  }
  return { calls, fetch, service }
}

function run(
  berth: ReturnType<typeof fakeBerth>,
  options: Record<string, unknown> = {}
) {
  return deploy({
    version: 'v5.19.20',
    config: {
      panel: 'https://berth.test',
      org: 'org_1',
      service: 'svc_1',
      environment: 'env_1',
      token: 'bmt_x',
    },
    readJournal: (tag: string) => journals[tag],
    fetch: berth.fetch as typeof globalThis.fetch,
    log: () => {},
    pollMs: 0,
    ...options,
  })
}

const writes = (berth: ReturnType<typeof fakeBerth>) =>
  berth.calls.filter((call) => call.method !== 'GET')

describe('deploy-berth', () => {
  it('points the service at the release and waits until it is live', async () => {
    const berth = fakeBerth(['queued', 'starting', 503, 'live'])
    await run(berth)
    expect(writes(berth)).toEqual([
      {
        method: 'PATCH',
        path: '/services/svc_1',
        body: { source: { image: 'ghcr.io/clippingkk/web:v5.19.20' } },
      },
      {
        method: 'POST',
        path: '/services/svc_1/deployments',
        body: { environment_id: 'env_1' },
      },
    ])
  })

  it('sets the previous version back when the release fails', async () => {
    const berth = fakeBerth(['starting', 'failed'])
    await expect(run(berth)).rejects.toThrow('ended as failed')
    expect(berth.service.source.image).toBe('ghcr.io/clippingkk/web:v5.19.19')
  })

  it('cancels and sets the previous version back when it takes too long', async () => {
    const berth = fakeBerth(['starting'])
    await expect(run(berth, { timeoutMs: -1 })).rejects.toThrow('in time')
    expect(writes(berth).map((call) => call.path)).toContain(
      '/deployments/dep_1/cancel'
    )
    expect(berth.service.source.image).toBe('ghcr.io/clippingkk/web:v5.19.19')
  })

  it('stops with exit 3 before changing anything when there are migrations', async () => {
    const berth = fakeBerth(['live'])
    const error = await run(berth, { version: 'v5.20.0' }).catch((e) => e)
    expect(error).toBeInstanceOf(DeployError)
    expect(error.exitCode).toBe(3)
    expect(error.message).toContain('0002_c')
    expect(writes(berth)).toEqual([])
  })

  it('goes on once the migrations are applied', async () => {
    const berth = fakeBerth(['live'])
    await run(berth, { version: 'v5.20.0', migrated: true })
    expect(berth.service.source.image).toBe('ghcr.io/clippingkk/web:v5.20.0')
  })

  it('rolls back to an older release without asking about migrations', async () => {
    const berth = fakeBerth(['live'], 'v5.20.0')
    await run(berth, { version: 'v5.19.19' })
    expect(berth.service.source.image).toBe('ghcr.io/clippingkk/web:v5.19.19')
  })

  it('changes nothing on a dry run', async () => {
    const berth = fakeBerth(['live'])
    await run(berth, { dryRun: true })
    expect(writes(berth)).toEqual([])
  })

  it('refuses a service that runs something else', async () => {
    const berth = fakeBerth(['live'], 'latest')
    await expect(run(berth)).rejects.toThrow('not a release')
    expect(writes(berth)).toEqual([])
  })

  it('refuses a version that is not a release tag', async () => {
    const berth = fakeBerth(['live'])
    await expect(run(berth, { version: 'main' })).rejects.toThrow('must look')
    expect(berth.calls).toEqual([])
  })
})
