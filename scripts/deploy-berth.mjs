// Deploy a ClippingKK web release to Berth (berth.asynctalk.com).
//
//   BERTH_TOKEN=bmt_… node scripts/deploy-berth.mjs [--dry-run] [--migrated] v5.19.20
//
// Run it from a checkout with the repository's tags. It:
//
//   1. stops with exit 3, changing nothing, when the release brings drizzle migrations
//      that the version on Berth didn't have: apply them by hand (DEPLOY.md), then run
//      it again with --migrated;
//   2. points the service at ghcr.io/clippingkk/web:<version> and deploys it. Berth
//      sends readers to the new copy only once /probe answers;
//   3. waits until it is live, or else points the service back at the previous version,
//      which never stopped serving.
//
// The repository is public, and so are its Actions logs: print no container logs here.

import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const IMAGE = 'ghcr.io/clippingkk/web'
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

export async function deploy({
  version,
  dryRun = false,
  migrated = false,
  config,
  readJournal,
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
  const { panel, org, service, environment, token } = config

  async function call(method, path, body) {
    const response = await fetch(`${panel}/api/v1/orgs/${org}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    const text = await response.text()
    if (response.ok) return JSON.parse(text)
    let detail = ''
    try {
      const { error } = JSON.parse(text)
      detail = `: ${error.code} ${error.message}`
    } catch {
      // Not Berth's JSON, so nothing worth printing.
    }
    throw new DeployError(
      `${method} ${path} answered ${response.status}${detail}`
    )
  }

  const setImage = (image) =>
    call('PATCH', `/services/${service}`, { source: { image } })

  const previous = (await call('GET', `/services/${service}`)).source?.image
  const current = previous?.startsWith(`${IMAGE}:`)
    ? previous.slice(IMAGE.length + 1)
    : ''
  if (!VERSION.test(current))
    throw new DeployError(
      `the Berth service runs '${previous}', not a release of ${IMAGE}`
    )
  log(`Berth is on ${current}`)

  const pending = newMigrations(readJournal(current), readJournal(version))
  if (pending.length > 0 && !migrated)
    throw new DeployError(
      `${version} brings migrations that ${current} didn't have: ${pending.join(', ')}. ` +
        'Nothing was changed. Apply them by hand (DEPLOY.md), then deploy again with --migrated.',
      3
    )

  const image = `${IMAGE}:${version}`
  if (dryRun) {
    log(`dry run: would deploy ${image} in place of ${current}`)
    return
  }

  await setImage(image)
  try {
    const { id } = await call('POST', `/services/${service}/deployments`, {
      environment_id: environment,
    })
    log(`deploying ${version} (${id})`)

    const deadline = Date.now() + timeoutMs
    let last = ''
    for (;;) {
      // A blip while polling must not undo a deployment that is going well.
      const status = await call('GET', `/deployments/${id}`).then(
        ({ deployment }) => deployment.status,
        () => last
      )
      if (status !== last) log(status)
      last = status
      if (status === 'live') break
      if (FAILED.has(status))
        throw new DeployError(
          `${version} ended as ${status}; its log is on the service's page in Berth`
        )
      if (Date.now() > deadline) {
        await call('POST', `/deployments/${id}/cancel`).catch(() => {})
        throw new DeployError(`${version} was not live in time`)
      }
      await sleep(pollMs)
    }
  } catch (error) {
    // The old copy still serves; this keeps a later redeploy from shipping the bad one.
    await setImage(previous).then(
      () => log(`Berth is set back to ${current}, which kept serving`),
      () => log(`could not set Berth back to ${current}; do it by hand`)
    )
    throw error
  }
  log(`${version} is live`)
}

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
      token: requireEnv('BERTH_TOKEN'),
    },
    readJournal: (tag) =>
      execFileSync('git', ['show', `${tag}:drizzle/meta/_journal.json`], {
        encoding: 'utf8',
      }),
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
