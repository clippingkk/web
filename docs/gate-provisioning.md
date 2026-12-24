# ClippingKK on Evonia Gate

Gate owns sign-in, verification/reset email, and new Stripe billing. ClippingKK keeps numeric user IDs, profiles, and reading data. There are no paid subscriptions to import. Athena (`../../athena/webapp`) supplied the integration reference; its global identity deletion behavior is deliberately not used.

## Deploy Gate first

Apply Gate's additive migration using its documented serialized migration process. `gate_billing_account.environment_id` is nullable for historical accounts. Before another product with existing billing creates new checkout sessions, assign each old account to its verified environment. Do not guess, duplicate customers, or change existing Stripe subscriptions. ClippingKK has no historical billing accounts.

Configure `RESEND_API_KEY` and `MAIL_FROM` in Gate. Use a sender verified in Resend. Gate's `/account/recovery` sends email verification/password reset links. Verification expires after an hour; reset links expire after an hour, and password reset revokes Gate browser sessions. Password changes and social-account management happen in Gate. No ClippingKK passwords are imported.

ClippingKK refuses an unverified email, so every authorization request carries `email_verification=required`: Gate holds a new reader on its "Check your email" page and continues the same request once the link is opened, on any device. A started sign-in therefore lives as long as the link (`LOGIN_TTL`, an hour). "Create an account" on `/auth` adds `screen_hint=signup`. A Gate release without these parameters ignores them, and the reader comes back to `/auth?error=EMAIL_VERIFICATION_REQUIRED`.

Configure GitHub, Google, and Apple in Gate's organization/project settings. Use the callback URLs shown there. Phone, WeChat, and wallet login remain legacy API features only. Existing users with unmatched phone/relay/provider emails need assisted recovery.

## Register ClippingKK

Create a project and environments in Gate. Register a confidential web OIDC client:

- Scopes: `openid profile email offline_access`. Register `offline_access` before starting login; it enables refresh grants.
- Production callback: `https://clippingkk.annatarhe.com/api/auth/callback`.
- Development callback: `http://localhost:3101/api/auth/callback`.
- Post-logout origins: `https://clippingkk.annatarhe.com/`, `http://localhost:3101/`. Ordinary ClippingKK logout does not use global Gate logout.
- `https://clippingkk.annatarhe.com` is one of Gate's built-in product audiences; use the same value in `GATE_RESOURCE`. For a custom origin, add it to Gate's `GATE_ALLOWED_AUDIENCES` and override `GATE_RESOURCE` to match.

### The iOS native client

The iOS app signs in through this backend (`/api/auth/native/*`, see [native-ios.md](native-ios.md)), which talks to Gate as a second, **native** OIDC client. Register one per environment:

- Type: **Native**. Gate derives `token_endpoint_auth_method=none`; there is no secret.
- Scopes: `openid profile email offline_access`. Tick `offline_access` at registration: it is what puts `refresh_token` in the client's grant types, and neither scopes nor grant types can be edited afterwards. Without it every session ends with the ten-minute access token, and the exchange endpoint refuses the grant with a 503 to make that visible.
- Redirect URI: `com.annatarhe.clippingkk://oauth/callback`, identical in every environment. Gate matches it exactly and a client's redirect URIs cannot be edited; a typo means registering a new client.
- No post-logout URIs.

Put the resulting client id in `GATE_NATIVE_CLIENT_ID`. The native client uses the same `GATE_RESOURCE` audience and service key as the web client.

Gate v0.1.9 removed `/authorize` and project roles, so there are no roles to create and sign-in makes no Gate API call after the token exchange. ClippingKK keeps its own authorization: administrators are the local user ids in `ROOT_USERS`, and being a Gate platform administrator does not make someone a ClippingKK administrator. The `users.gate_provisioned_at` column is left from the role era and is no longer written.

Create a project API key with `billing:read`, `billing:write`, and `users:write` (Gate's migration 0010 rewrote older service keys to these scopes). Keep the key on the server. A key used for project deletion must be authorized for every environment in which this product has a billing account; a pinned key cannot erase another environment's subscriptions. Prefer separate Gate projects for independently operated staging and production deployments.

Create an active `premium` plan with `entitlements: { "premium": true }`, using the current ClippingKK Stripe price for that environment. Configure the environment Stripe connection and its webhook at `/api/v1/webhooks/stripe/{environmentId}` with the `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.paid` events. Enable Stripe's customer portal. Remove the old ClippingKK webhook destination; the old endpoint now returns 410. Payment confirmation remains pending until Gate has processed the webhook and resolved Premium access. App Store subscriptions reach Gate as `apple_iap` grants written by ClippingKK; see [billing.md](billing.md) for the full billing setup and the `/api/billing/diagnostics` check.

## ClippingKK environment and migration

```dotenv
APP_ORIGIN=https://clippingkk.annatarhe.com
GATE_BASE_URL=https://evonia-gate.annatarhe.com
GATE_CLIENT_ID=...
GATE_CLIENT_SECRET=...
GATE_NATIVE_CLIENT_ID=...
GATE_PROJECT_ID=...
GATE_ENVIRONMENT_ID=...
GATE_API_KEY=...
GATE_RESOURCE=https://clippingkk.annatarhe.com
LEGACY_AUTH_ENABLED=1
```

Set `DATABASE_URL` and `REDIS_URL` as usual. Keep the existing `JWT_SECRET` while `LEGACY_AUTH_ENABLED=1`; the flag defaults to `0`. Retain provider/legacy encryption secrets only while old clients need them. Browser APIs use the same origin; `NEXT_PUBLIC_API_HOST` must not redirect browser authentication to an older backend.

Apply the committed ClippingKK SQL migrations before starting the application. No destructive user backfill runs. Users authenticate through Gate once: a unique case-insensitive verified email match attaches their original numeric account. Conflicts and deleted accounts fail closed. Local name/avatar/bio/domain remain product-owned; a later Gate email change cannot change the subject binding.

Gate-unlinked legacy clients retain non-billing functionality while compatibility is enabled. Linked legacy clients use Gate permissions and Premium access. Legacy payment sheets return `GATE_UPGRADE_REQUIRED`; they cannot issue local Premium access. iOS builds that sign in through Gate use a native credential and do not depend on this flag; earlier iOS builds do. Turn off `LEGACY_AUTH_ENABLED` after clients migrate. Keep schema compatibility fields until those consumers retire.

## Assisted account recovery

Verify ownership of **both** the old ClippingKK account and the target Gate identity outside this command and retain evidence under a support ticket. The command does not infer proof from a claimed email and never merges profiles or transfers an existing binding.

```sh
node --env-file=.env.local scripts/recover-gate-account.mjs --user-id 42 --gate-subject gate-subject-id --ticket support-123 --operator support-operator --verified
```

Review the preview, then repeat with `--apply`. The binding and `account_recovery_audit` entry commit together. The user's next verified Gate login signs in to that account. Use the intended environment's database; never run migration tests against production.

## Deletion and operations

Deletion disables the local account and writes `account_deletions` in one transaction. All sessions and legacy tokens check that active account before granting access. The worker inside every web process retries pending deletion every 15 seconds, revokes ClippingKK sessions, removes Gate access to this project, cancels its subscriptions, and removes local owned/dependent data. Gate's shared identity, browser sessions, other projects, and accounting records survive. A later registration gets a new numeric account.

A 202 means queued, not completed. Inspect `account_deletions.completed_at` for completion. Pending rows survive a process restart and Gate/Redis failures. Logs record retries without email, tokens, or content; investigate sustained retries.

Monitor `auth.gate.*`, `auth.account.delete`, and `payment.gate.*` operations, failed callbacks, refresh failures, Gate availability, and deletion backlog. Rollback should retain the additive database schema and Gate data; do not revive deleted accounts or switch billing back to local extension logic.

## Reproducible contracts and validation

Gate's production OpenAPI snapshot is vendored in `openapi/gate.json`. After an intentional Gate API change, regenerate Gate's snapshot, copy it here, and run `pnpm gate:generate`. The generator uses a scoped TypeScript 5.9 compiler API dependency; application checks continue using TypeScript 7.

Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm build`. Gate has its own test/typecheck/lint/build and OpenAPI snapshot checks. Database tests run against in-memory PGlite, never operator databases. Complete live OIDC, delivered mail, Redis rotation, Stripe test checkout/cancellation, and browser QA with provisioned test credentials before production deployment.

### Validation recorded for this change

- ClippingKK: 107 tests pass, TypeScript passes, lint completes with existing/generated-code warnings, formatting passes, and production build passes. GraphQL regeneration produces no contract diff.
- Gate: 79 tests pass; TypeScript, lint, formatting, and production build pass. OpenAPI snapshot and ClippingKK client bindings are regenerated.
- Browser: local sign-in and pricing layouts checked at mobile and desktop widths. Gate was intentionally unconfigured for this UI check; no checkout session was created.
- Database coverage uses PGlite. Redis rotation and Stripe responses are mocked. Real OIDC/provider sign-in, PostgreSQL/Redis concurrency, delivered Resend mail, and Stripe test-mode checkout/webhooks remain rollout verification steps requiring a provisioned test environment. No production accounts, migrations, or deployments were changed.
