# Docker Self-Hosting

Docker is the supported production deployment method for ClippingKK. The
recommended topology is a version-pinned application container connected to
durable PostgreSQL and Redis services, with TLS terminated by a reverse proxy.
The application listens on port `3000` inside the container.

The repository's `compose.yaml` is for local development only. It uses
development credentials and publishes database ports, so do not use it as a
production configuration.

## Prerequisites

- A Docker host with access to PostgreSQL 18 with the PGroonga extension. Production runs
  `ghcr.io/rawback-app/db:18-3.6`; a managed service without PGroonga cannot serve search (see
  [`docs/database.md`](./docs/database.md))
- Redis 7.2 or a compatible managed service, with persistence enabled
- A hostname and TLS-capable reverse proxy
- A checkout matching the deployed release for migrations and preflight checks
- Node.js 26.15.0 or later (`.node-version`) and pnpm 12 on the migration host

## Configure the environment

Create a root-owned file such as `/opt/clippingkk/web.env`:

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://clippingkk:replace-me@postgres.example:5432/clippingkk
DATABASE_POOL_MAX=10
REDIS_URL=redis://:replace-me@redis.example:6379/1
QUEUE_REDIS_URL=redis://:replace-me@redis.example:6379/2
JWT_SECRET=replace-with-a-long-random-secret
APP_ORIGIN=https://clippingkk.example.com
CORS_ALLOWED_ORIGINS=https://clippingkk.example.com
ROOT_USERS=1
WORKER_CONCURRENCY=1
DEBUG=false
```

Restrict access with `chmod 600 /opt/clippingkk/web.env`. Keep the same
`JWT_SECRET` when upgrading an existing installation; changing it invalidates
issued tokens. Use distinct Redis databases for cache and queue data. Configure
optional authentication, payment, email, object-storage, and observability
integrations from `.env.example` only when those features are enabled.

The application validates its server environment before accepting requests. A
missing or invalid `DATABASE_URL` or `REDIS_URL` causes the container to exit
during startup. `JWT_SECRET` must contain at least eight characters when
`LEGACY_AUTH_ENABLED=1`. This validation does not connect to
PostgreSQL or Redis; use `/probe` to verify service connectivity.

The container then verifies that PostgreSQL carries every table and column
`src/server/db/schema.ts` declares, and exits listing anything missing rather
than failing each request with `column ... does not exist`. Only existence is
checked, never types, defaults or index names. A database it cannot reach is
logged and does not block startup, because that failure is transient. Set
`DB_SCHEMA_CHECK=0` to boot anyway; `/probe` still reports the drift.

Server configuration is read at process startup or request time, so builds do
not require deployment secrets or running PostgreSQL and Redis services. Supply
configuration through container environment variables (including Docker's
`--env-file`) or a read-only file mounted at `/app/.env`. The mounted file is
optional; injected environment variables take precedence. Restart the process
after changing server configuration; the same image can be reused across
environments.

`NEXT_PUBLIC_*` values are embedded into browser assets during the image build.
They are not runtime secrets and changing them requires a new image. The
published image already contains its release-time values.

## Prepare the database

Back up PostgreSQL and Redis before every upgrade. From a source checkout that
matches the container version, install dependencies and inject the production
connection variables through your shell or secret manager:

```bash
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:preflight
```

Migrations are not run automatically by the application container. Migration
`0009` creates the PGroonga extension and search indexes; it needs a superuser
unless the database already has the extension, and it blocks writes to
`clippings` while the index builds. For a large table, build the indexes
concurrently first, as [`docs/database.md`](./docs/database.md#migration-0009)
describes. `pnpm db:preflight` fails while either is missing. For a
legacy Go-backend cutover, follow the ordering and queue-drain instructions in
[`docs/backend-migration.md`](./docs/backend-migration.md) instead.

## Run a released image

Choose an explicit release rather than `latest`. Replace the example version
before running these commands:

```bash
CK_VERSION=5.15.0
CK_IMAGE=registry.cn-shanghai.aliyuncs.com/annatarhe/clippingkk-web:$CK_VERSION

docker pull "$CK_IMAGE"
docker run -d \
  --name clippingkk-web \
  --restart unless-stopped \
  --env-file /opt/clippingkk/web.env \
  -p 127.0.0.1:3101:3000 \
  "$CK_IMAGE"
```

Proxy the public HTTPS hostname to `127.0.0.1:3101` and preserve the original
host and forwarding headers. Do not expose PostgreSQL or Redis publicly.

Every application container also runs the BullMQ worker and the account
deletion loop; there is no separate worker service to deploy. Jobs are locked
through Redis and PostgreSQL, so multiple replicas are safe. Increase
`WORKER_CONCURRENCY` only after observing database and Redis load.

## Verify the deployment

The readiness endpoint returns `204` only when both PostgreSQL and Redis are
reachable:

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3101/probe
docker logs --tail 200 clippingkk-web
```

Also smoke-test sign-in, `/api/v2/graphql`, uploads, and any enabled payment or
export integrations. For Premium, sign in as an administrator and open
`/api/billing/diagnostics`; every check should be `ok` (see
[`docs/billing.md`](./docs/billing.md)). A `503` from `/probe` means at least one required data
service is unavailable, or that the database schema has drifted from
`src/server/db/schema.ts`; the response body names which.

## Build from source

Build the standalone Next.js image. AI prompts are version controlled and need
no generation step. Supply `ANTHROPIC_API_KEY` as a runtime secret (and optionally
`AI_CHAT_MODEL`, `AI_TITLE_MODEL`) before enabling AI features; no AI credentials are
needed during the build.

```bash
docker build \
  --build-arg GIT_COMMIT="$(git rev-parse HEAD)" \
  -t clippingkk-web:"$(git describe --tags --always)" \
  .
```

Pass only public build values as build arguments. Supply database credentials,
JWT keys, and integration secrets at runtime through `--env-file` or a secret
manager. Docker excludes `.env` files from the build context so server secrets
are neither loaded by `next build` nor copied into the standalone image.

## Upgrade and rollback

For an upgrade, retain the previous image tag, back up durable services, apply
the new release's migrations, and recreate the container with the same runtime
environment. Then verify `/probe` and application flows. The new container
starts processing queued jobs as soon as it boots.

To roll back, recreate the container from the previous pinned image. Database
migrations may not be backward-compatible; restore the pre-upgrade backup when
the older application cannot use the migrated schema.

## ClippingKK's own server

clippingkk.annatarhe.com runs on `qcloud-gz` under podman. Each release deploys
itself: once Node.js CI has pushed the release's image, it calls the Docker
Deployment workflow (`.github/workflows/docker.yml`), which runs
`scripts/deploy.sh <tag>` over SSH. By hand, from a checkout with the tag:

```bash
scripts/deploy.sh --dry-run v5.19.12 # checks and plan only
scripts/deploy.sh v5.19.12
```

The script runs the release through the `,run-ck-web` alias in the server's
`config.fish`, which holds the run flags and their secrets; it swaps only the
image tag, then moves the alias to the new version once `/probe` answers `204`.
It pulls first, stops the old container (it keeps it, stopped) and, when the new
one is not healthy, starts the old one again. Redeploy an older tag the same
way to roll back, or run the workflow from the Actions tab.

Migrations stay manual. When the release brings a migration that `ck2` has not
applied, the script exits `3` before pulling or stopping anything, and the
running version keeps serving. Back up `ck2` (`pg_dump -Fc`), run
`pnpm db:migrate` from the release's checkout over an SSH tunnel to the
server's PostgreSQL, then re-run the failed job.

When the image build fails or stalls (it is stopped after 10 minutes), use "Re-run
failed jobs" on the release's Node.js CI run: it finds the release tag of its
commit again, then builds and deploys it. This works only for the latest release.

CI connects with its own key, marked `restrict` in `authorized_keys`, through
the `DEPLOY_SSH_KEY`, `DEPLOY_SSH_HOST` and `DEPLOY_SSH_KNOWN_HOSTS` secrets.
The repository is public, and so are its Actions logs, so the script never
prints container logs there; read them on the server with `podman logs`.
