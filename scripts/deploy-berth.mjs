// Deploy a ClippingKK web release to Berth (berth.asynctalk.com).
//
//   node scripts/deploy-berth.mjs [--dry-run] [--migrated] v5.19.20
//
// The Docker Deployment workflow runs it, from a checkout with every tag. It:
//
//   1. signs in with the workflow's GitHub identity token. Berth trusts this repository's
//      `main` branch and `production` environment to deploy this one service, so there is
//      no secret to store;
//   2. stops with exit 3, changing nothing, when the release brings drizzle migrations
//      that the version on Berth didn't have: apply them by hand (DEPLOY.md), then run
//      it again with --migrated;
//   3. deploys the release's image from ghcr.io by digest and waits until it is live.
//      Berth sends readers to the new copy only once /probe answers, so when a release
//      doesn't start, the previous one keeps serving.
//
// The repository is public, and so are its Actions logs: print no container logs here.

import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const REPOSITORY = 'clippingkk/web'
const IMAGE = `ghcr.io/${REPOSITORY}`
const VERSION = /^v\d+\.\d+\.\d+$/
const FAILED = new Set(['failed', 'rolled_back', 'superseded', 'cancelled'])

/** A refusal whose message is the whole explanation; `exitCode` is the process's. */
export class DeployError extends Error {
  constructor(message, exitCode = 1) {
    super(message)
    this.exitCode = exitCode
  }
}

/** The tags of a drizzle journal, oldest first. */
function journalTags(journal) {
  return JSON.parse(journal).entries.map((entry) => entry.tag)
}

/** Migrations in `next` that `current` lacks. */
export function newMigrations(current, next) {
  const known = new Set(journalTags(current))
  return journalTags(next).filter((tag) => !known.has(tag))
}

const MANIFEST_TYPES = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ')

export async function deploy({
  version,
  dryRun = false,
  migrated = false,
  config,
  git,
  fetch = globalThis.fetch,
  log = console.log,
  pollMs = 5_000,
  timeoutMs = 10 * 60_000,
}) {
  if (!VERSION.test(version))
    throw new DeployError(
      `the version must look like v5.19.20, not '${version}'`,
      2
    )
  const { panel, org, service, environment, github } = config

  const send = (url, options) =>
    fetch(url, { ...options, signal: AbortSignal.timeout(30_000) })

  /** The JSON of a response, or a DeployError that says what was refused. */
  async function read(response, what) {
    const text = await response.text()
    if (response.ok) return JSON.parse(text)
    let detail = ''
    try {
      const { error } = JSON.parse(text)
      detail = `: ${error.code} ${error.message}`
    } catch {
      // Not Berth's JSON, so nothing worth printing.
    }
    throw new DeployError(`${what} answered ${response.status}${detail}`)
  }

  /** Trades the workflow's GitHub identity for a 15-minute token for this service. */
  async function signIn() {
    const url = new URL(github.idTokenUrl)
    url.searchParams.set('audience', `berth-deploy:${new URL(panel).host}`)
    const { value } = await read(
      await send(url.href, {
        headers: { authorization: `Bearer ${github.idTokenRequestToken}` },
      }),
      'GitHub identity token'
    )
    const { token } = await read(
      await send(`${panel}/api/v1/deploy-grants/github`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${value}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          org_id: org,
          service_id: service,
          environment_id: environment,
        }),
      }),
      'Berth sign-in'
    )
    return token
  }

  /** A function giving a release's digest on ghcr.io, or null when it isn't there. */
  async function openRegistry() {
    const basic = Buffer.from(`${github.actor}:${github.token}`)
    const { token } = await read(
      await send(
        `https://ghcr.io/token?service=ghcr.io&scope=repository:${REPOSITORY}:pull`,
        { headers: { authorization: `Basic ${basic.toString('base64')}` } }
      ),
      'ghcr.io sign-in'
    )
    return async (tag) => {
      const response = await send(
        `https://ghcr.io/v2/${REPOSITORY}/manifests/${tag}`,
        {
          method: 'HEAD',
          headers: { authorization: `Bearer ${token}`, accept: MANIFEST_TYPES },
        }
      )
      if (response.status === 404) return null
      const digest = response.headers.get('docker-content-digest')
      if (!response.ok || !digest)
        throw new DeployError(`ghcr.io answered ${response.status} for ${tag}`)
      return digest
    }
  }

  const digestOf = await openRegistry()
  const digest = await digestOf(version)
  if (!digest) throw new DeployError(`${IMAGE}:${version} is not on ghcr.io`)

  const token = await signIn()
  const call = async (method, path, body) =>
    read(
      await send(`${panel}/api/v1/orgs/${org}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      }),
      `${method} ${path}`
    )

  /** The release that an image on Berth is: named by its tag, or by its digest. */
  async function releaseOf(image) {
    const [, tag, running] =
      image?.match(/^ghcr\.io\/clippingkk\/web(?::([^@]+))?(?:@(.+))?$/) ?? []
    if (tag) return VERSION.test(tag) ? tag : undefined
    if (!running) return undefined
    if (running === digest) return version
    for (const release of git.releases().slice(0, 50))
      if ((await digestOf(release)) === running) return release
  }

  const live = await call(
    'GET',
    `/services/${service}/deployments?environment=${environment}&status=live&limit=1`
  )
  const running = live.items[0]?.image
  const current = await releaseOf(running)
  if (!current)
    throw new DeployError(
      `Berth runs '${running}', which is not a release of ${IMAGE}`
    )
  log(`Berth is on ${current}`)

  const pending = newMigrations(git.journal(current), git.journal(version))
  if (pending.length > 0 && !migrated)
    throw new DeployError(
      `${version} brings migrations that ${current} didn't have: ${pending.join(', ')}. ` +
        'Nothing was changed. Apply them by hand (DEPLOY.md), then deploy again with --migrated.',
      3
    )

  if (dryRun) {
    log(`dry run: would deploy ${version} (${digest}) in place of ${current}`)
    return
  }

  // Berth refuses the image unless its revision label is the release's commit.
  const { id } = await call('POST', `/services/${service}/deployments`, {
    environment_id: environment,
    mode: 'image',
    image: `${IMAGE}@${digest}`,
    ref: git.commit(version),
  })
  log(`deploying ${version} (${id})`)

  const deadline = Date.now() + timeoutMs
  let last = ''
  for (;;) {
    // A blip while polling must not fail a deployment that is going well.
    const status = await call('GET', `/deployments/${id}`).then(
      ({ deployment }) => deployment.status,
      () => last
    )
    if (status !== last) log(status)
    last = status
    if (status === 'live') break
    if (FAILED.has(status))
      throw new DeployError(
        `${version} ended as ${status}, so ${current} should still be serving; ` +
          "its log is on the service's page in Berth"
      )
    if (Date.now() > deadline) {
      await call('POST', `/deployments/${id}/cancel`).catch(() => {})
      throw new DeployError(
        `${version} was not live in time; check the service's page in Berth`
      )
    }
    await sleep(pollMs)
  }
  log(`${version} is live`)
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

function requireEnv(name) {
  const value = process.env[name]
  if (!value) throw new DeployError(`${name} is not set`, 2)
  return value
}

async function main() {
  const args = process.argv.slice(2)
  const flags = new Set(args.filter((arg) => arg.startsWith('-')))
  const versions = args.filter((arg) => !arg.startsWith('-'))
  const known = ['--dry-run', '--migrated']
  if (versions.length !== 1 || [...flags].some((flag) => !known.includes(flag)))
    throw new DeployError(
      'Usage: node scripts/deploy-berth.mjs [--dry-run] [--migrated] <version>',
      2
    )

  await deploy({
    version: versions[0],
    dryRun: flags.has('--dry-run'),
    migrated: flags.has('--migrated'),
    config: {
      panel: requireEnv('BERTH_PANEL'),
      org: requireEnv('BERTH_ORG'),
      service: requireEnv('BERTH_SERVICE'),
      environment: requireEnv('BERTH_ENVIRONMENT'),
      github: {
        // GitHub sets both when the job has `id-token: write`.
        idTokenUrl: requireEnv('ACTIONS_ID_TOKEN_REQUEST_URL'),
        idTokenRequestToken: requireEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN'),
        actor: requireEnv('GITHUB_ACTOR'),
        token: requireEnv('GITHUB_TOKEN'),
      },
    },
    git: {
      journal: (tag) => git('show', `${tag}:drizzle/meta/_journal.json`),
      commit: (tag) => git('rev-parse', `${tag}^{commit}`),
      releases: () =>
        git('tag', '--list', 'v*', '--sort=-v:refname').split('\n'),
    },
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    await main()
  } catch (error) {
    console.error(`deploy: ${error.message}`)
    process.exitCode = error.exitCode ?? 1
  }
}
