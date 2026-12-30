# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is the **ClippingKK web application** - a Next.js 15 application for managing and sharing Kindle book highlights/clippings with social features, AI enhancements, and various export options.

**Package Manager**: This project uses **pnpm** exclusively. Do not use npm or yarn. All commands should be run with `pnpm`.

## Development Commands

**Essential commands:**

- `pnpm dev` - Start development server on port 3101
- `pnpm build` - Build for production (runs GraphQL codegen first)
- `pnpm test` - Run Vitest tests in happy-dom
- `pnpm test -- [path/to/test]` - Run a specific test file
- `pnpm test -- --watch` - Run tests in watch mode
- `pnpm lint` - Run oxlint linter
- `pnpm lint:fix` - Auto-fix linting issues with oxlint
- `pnpm format` - Format code with oxfmt
- `pnpm format:check` - Check formatting without writing
- `pnpm codegen` - Generate GraphQL types from schema

**Additional commands:**

- `pnpm test:update` - Update Vitest snapshots
- `pnpm start` - Start production server

## Architecture Overview

### Next.js App Router Structure

- Uses Next.js 15 with App Router and React 19
- Dynamic routing: `/dash/[userid]/` for user-specific pages
- Server-side metadata generation and prefetching
- Nested layouts with dedicated loading/error states

### Data Layer

- **GraphQL**: Apollo Client in server components only; the browser uses `graphqlRequest` (`src/services/graphql-client.ts`) with React Query
- **REST API**: "Wenqu" service for book metadata via `wenquRequest()`
- **State Management**: XState for the Kindle import flow (`src/hooks/my-file.machine.ts`), React Query for Wenqu book metadata
- **Caching**: Wenqu queries are fresh for 3 days; other React Query queries go stale after a few seconds

### Authentication Flow

Sign-in goes through **Gate** (OIDC): `/auth` → `/api/auth/login` → Gate → `/api/auth/callback`,
which stores the session in Redis and sets the HttpOnly `ck-session` cookie.

- Server components: `getViewer()` / `requireViewer()` / `requireViewerRoute()` (`src/server/data/`)
- Build sign-in links with `authHref(next)` so readers come back to where they were
- Premium status comes from Gate (`premiumEndAt`); administrators are the local user ids in
  `ROOT_USERS` (`canAdmin`, `isAdmin` on the viewer). Gate keeps no product roles or permissions

## Key Patterns

### GraphQL Integration

```typescript
// Server components (src/server/data/*): UNAUTHORIZED redirects to sign-in with
// `next`, NOT_FOUND/FORBIDDEN render not-found. doApolloServerQuery is deprecated.
const data = await serverQuery(ProfileDocument, { id })
const viewer = await getViewer() // or requireViewer() / requireViewerRoute()
const user = await resolvePathUser(params.userid)

// Client components: no Apollo in the browser. graphqlRequest posts the generated
// document to /api/v2/graphql; wrap reads in React Query, writes in useGraphQLMutation.
// A resolver error toasts unless { quiet: true } (pass it when the caller shows its own).
const { data } = useQuery({
  queryKey: ['graphql', 'Profile', id],
  queryFn: ({ signal }) => graphqlRequest(ProfileDocument, { id }, { signal }),
})
const follow = useGraphQLMutation(FollowUserDocument, { quiet: true })
await follow.mutateAsync({ targetUserID })
```

Links: build sign-in links with `authHref(next)` (`src/lib/auth-href.ts`) and user
URLs with `dashHref` / `clippingHref` / `bookHref` (`src/utils/profile.utils.ts`),
never by hand.

The GraphQL API lives in this same project (`src/app/api/v2/graphql/route.ts`, backed by
`src/server/graphql/`). Server components therefore execute **in-process** against the yoga
instance via `src/server/graphql/local-transport.ts` — no socket, no DNS, no TLS. Only the
browser client talks HTTP. Never point the server Apollo client at an absolute origin; that
reintroduces a public round-trip to reach code already loaded in the same process.

### Server-Client Data Flow

Server components prefetch with React Query, client hydrates:

```typescript
// Server prefetch
await rq.prefetchQuery({ queryKey: ['key'], queryFn: fetcher })
const dehydratedState = dehydrate(rq)

// Client hydration
<HydrationBoundary state={dehydratedState}>
```

### Component Organization

- **Naming**: kebab-case directories, PascalCase components
- **Structure**: Feature-based organization (`book-cover/`, `clipping-item/`)
- **Types**: Generated GraphQL types, strict TypeScript throughout

## Important File Locations

**Configuration:**

- `codegen.yml` - GraphQL code generation
- `next.config.ts` - Next.js config with image domains
- `src/styles/tailwind.css` - Tailwind v4 entry (CSS-first, no `tailwind.config.js`)
- `src/styles/theme.css` - the app's design tokens, type roles and utilities
- `.oxlintrc.json` - oxlint linting rules
- `.oxfmtrc.json` - oxfmt formatting rules

**Core Services:**

- `src/services/apollo.server.ts` - Server-side Apollo Client setup
- `src/services/apollo.shard.ts` - Shared Apollo configuration
- `src/services/wenqu.ts` - External book service API
- `src/server/graphql/yoga.ts` - The graphql-yoga instance shared by the route handler and RSC
- `src/server/graphql/local-transport.ts` - In-process GraphQL transport for server components

**Generated Code:**

- `src/gql/graphql.ts` - GraphQL types and typed `XxxDocument`s (auto-generated, gitignored)
- `src/schema/generated.tsx` - GraphQL schema types (auto-generated)
- `src/schema/` - GraphQL schema definitions

## Testing

- **Framework**: Vitest
- **Main test**: `/test/main.test.ts`
- **Coverage**: Uses v8 provider with text/lcov output
- **Setup**: `/test/setup.ts` for global test configuration
- **Environment**: happy-dom for React component testing

## GraphQL Schema Updates

When schema changes occur:

1. Download new schema from GraphQL endpoint
2. Place in `src/schema/` directory
3. Run `pnpm codegen` to regenerate TypeScript types

## Environment Variables

- `CACHE_REDIS_URI` - Redis connection for caching
- `RSC_LOGGED_INFO_SECRET` - Server component logging
- `ANTHROPIC_API_KEY`, `AI_CHAT_MODEL`, `AI_TITLE_MODEL` - server-only AI configuration (Claude
  through the AI SDK); `AI_CREDITS_FREE` / `AI_CREDITS_PREMIUM` - monthly AI credits
- `GATE_WEBHOOK_SECRET` - the `whsec_` secret of the Gate webhook endpoint that refills Premium
  credits on a paid invoice

## State Management Guidelines

- Use XState for complex UI flows with multiple states/transitions
- Use React Query for server state management and caching
- Combine both for auth flows and data-heavy operations

## Internationalization (i18n)

The application supports multiple languages using **i18next** with Next.js integration.

### Supported Languages

- **English (en)** - Default/fallback language
- **Chinese (zh/zhCN)** - Simplified Chinese
- **Japanese (ja)**
- **Korean (ko)**

### i18n Architecture

- **Server Components**: `const { t } = await getTranslation(undefined, 'ns')` from `src/i18n/index.ts`
- **Client Components**: `useTranslation(undefined, 'ns')` from `src/i18n/client.ts`
- **Hydration**: `src/i18n/root.tsx` seeds a per-request i18next instance with the reader's
  language, so client components render the right language on the server too
- **New namespace files** must be added to `NAMESPACES` in `src/i18n/namespaces.ts` (a test checks
  the list and that every language has the same keys)
- Never write `t('key') ?? 'fallback'` — `t` never returns nullish
- **Translation Files**: Located in `src/locales/{language}.json` and `src/locales/{language}/{namespace}.json`
- **Language Detection**: Stored in cookies using `STORAGE_LANG_KEY`
- **Resource Loading**: Dynamic imports via `i18next-resources-to-backend`

### Usage Pattern

```typescript
// Server component
import { getTranslation } from '@/i18n'

async function ServerComponent() {
  const { t } = await getTranslation(undefined, 'namespace')
  return <div>{t('key')}</div>
}

// Client component
import { useTranslation } from '@/i18n/client'

function ClientComponent() {
  const { t } = useTranslation(undefined, 'namespace')
  return <div>{t('key')}</div>
}
```

### Language Mapping

- Chinese variants (`zh`, `zh-CN`, etc.) are normalized to `zhCN` for file loading
- Cookie value determines default language, falls back to `en`

## Database

PostgreSQL is `ghcr.io/rawback-app/db:18-3.6` (PostgreSQL 18 with PGroonga) in production and in
`compose.yaml`. The schema is `src/server/db/schema.ts`; `pnpm db:generate` writes
migrations to `drizzle/`. Search (GraphQL `search`, MCP `search_clippings`) uses PGroonga only through
`clippingMatches` / `userMatches` in `src/server/db/search.ts`, never a table-wide `ILIKE`. Keep each
expression identical to its index and keep the `pgroonga_condition(..., index_name)`, or matching
changes with the query plan. Tests that need a database run on PGlite through `migratePglite(pg)`
(`src/server/db/__tests__/pglite.ts`, a stand-in for PGroonga); `pgroonga.test.ts` runs against the
real image when `TEST_DATABASE_URL` is set. See `docs/database.md`.

## Deployment

A release deploys itself to Berth (the maintainer's own platform): Node.js CI builds the image, copies
it to `ghcr.io/clippingkk/web`, then calls `.github/workflows/docker.yml`, which deploys it with
Berth's action (`evumi/berth-deploy`). There is no deploy secret: Berth trusts `main` and the
`production` environment through GitHub's identity token. The old version serves until the new one
answers `/probe`, and stays when it doesn't. It never migrates: a release with new drizzle migrations
stops before changing anything until they are applied by hand and the workflow is run with "migrated"
ticked. The action prints the container's start-up output to public Actions logs, so never log
anything about a reader at boot. See `DEPLOY.md`.

## Billing and Premium

Gate owns Stripe (checkout, portal, webhook); promotion codes are Stripe's own, typed on Stripe
Checkout's page (`allowPromotionCodes`) and read back for the success page's receipt. The iOS app
sells App Store subscriptions that ClippingKK verifies (`src/server/billing/apple/`) and writes to
Gate as one `apple_iap` grant per reader. Premium is decided only by `isPremium(userId)`
(`src/server/billing/premium.ts`), which reads Gate's `premiumEndAt`; badges use the lenient
`userPremiumEndAt` loader. Never read `users.premium_end_at` or the `orders` table (legacy). See
`docs/billing.md`.

AI is paid in credits, not gated on Premium (`src/server/ai/credits.ts`, `docs/ai-chat.md`). One
credit is 10,000 µ$ of model cost (`src/server/ai/pricing.ts`), and readers only ever see credits.
Free gets 30 a month, refilled on the 1st; Premium gets 500, refilled on each payment: Gate forwards
Stripe's paid invoices as signed webhooks to `/api/billing/gate/webhooks`
(`src/server/billing/gate-webhooks.ts`), and an Apple transaction refills through `refillForPurchase`.
Every run holds credits first (`holdCredits`, a 402 `CREDITS_EXHAUSTED` with `plan` and `resetsAt`)
and settles the real usage or releases the hold. There are no top-ups: Free upgrades, Premium waits.
`/api/v3/credits` and `/api/v3/credits/usage` back Settings → AI credits and the apps' meters.

## MCP Server

`/api/v3/mcp` is a read-only MCP server (protocol 2026-07-28, `@modelcontextprotocol/server` v2)
over the caller's own library. Tools live in `src/server/mcp/tools/`, their SQL in
`src/server/mcp/queries.ts`, and every query must stay scoped to `createdBy = userId`. Callers use
`ck_mcp_` personal access tokens (Settings → AI & MCP) or Gate OAuth tokens audienced at
`GATE_RESOURCE`. See `docs/mcp.md`.

## Email Import

Readers email Kindle notebook exports (HTML) to `INBOUND_EMAIL_ADDRESS`. Resend calls
`/api/v3/inbound/resend` (`email.received`), which queues an `import-email` job. The worker
(`src/server/email-import/import.ts`) imports only for a sender verified under Settings → Email
import (`email_bindings`, at most 10 per reader). Any other sender is logged and gets the notebook
back as a JSON file (`reply.ts`): at most 5 a day and 30 a month per sender, 500 a day in all.
Highlights go through `insertClippings` (`src/server/clippings/create.ts`, shared with
`createClippings`), and notes go to `reader_notes`. Every attempt is recorded in `inbound_emails`
(`records.ts`): readers see their own under Settings → Email import, and administrators see mail no
verified address sent at `admin/inbound-emails`. The iOS app reads the same through
`GET /api/v3/email-import` and `GET /api/v3/reader-notes`, and manages addresses through
`/api/v3/email-bindings`. See `docs/email-import.md`.

## Book Comments

A book has one discussion, keyed by its Douban id and shown on every reader's page for it
(`?tab=discussion` on `/dash/[userid]/book/[bookid]`). Rows live in `book_comments`, apart from
highlight comments (`comments`), behind `bookComments` / `createBookComment` / `deleteBookComment`
(`src/server/book-comments/`). Posting needs a highlight from the book the poster can see; 40–5,000
characters; 20 an hour; the author or an administrator deletes. The web reuses
`src/components/comment/*` with a `CommentTarget`. See `docs/book-comments.md`.

## Highlights page

`/dash/[userid]/highlights` lists one reader's highlights with search (PGroonga), book, visibility
and note filters, sort and grid/list, grouped by month in the reader's time zone. The owner sees
Only me highlights and Kindle notes; others see public ones only. Reads are in
`src/server/highlights/list.ts`, the browser pages through `GET /api/v3/highlights`, and the URL
holds the filters (`src/lib/highlights.ts`). The profile shows the six newest. See
`docs/highlights.md`.

## Wrapped

`/report/wrapped/[year]` (`?uid=` for another reader) is the year as a full-screen story, outside the
marketing shell (the other report pages sit in the `(shell)` route group). `loadWrapped`
(`src/server/reports/wrapped.ts`) reads the year's highlights that the viewer may see;
`buildWrapped`, `buildShelf` (Wenqu facts) and `toWrappedView` in `src/lib/wrapped/` are pure and
tested. Days are counted in the reader's time zone (`ck-tz` cookie). The player and pages are in
`src/components/wrapped/`, and all of their styling in `src/styles/wrapped.css`: fixed ink, paper,
blue and marker grounds (not lake tokens), and `wr-*` utilities that scale with the page (`--u`), so
never use `text-*` or `p-*` sizes inside a page. The iOS app opens it in a web view with the
`ck-native` cookie. See `docs/wrapped.md`.

## AI Chat

`/` is the chat. Signed out it is `GuestHome` (`src/components/ai-chat/`): the composer, suggestion
chips and a strip of public highlights, books and readers that swap one card at a time. A question
asked there is kept in `localStorage` (`ck:pending-ask`) and sends itself after sign-in (`/?ask=1`).
Signed in, `/` and every `/dash` page share the workspace (`src/components/workspace/`,
`docs/workspace.md`): the menu, the chat, and the page itself in a resizable panel beside it,
with tabs. Each conversation has its own URL, `/chat/<id>`; `/` is a new chat (old `/?c=<id>` links
redirect). The old landing page lives at `/about`.
Chat uses the AI SDK's `useChat` against `POST /api/v3/chat` (`src/server/ai/chat/`): Claude with tools over the reader's
library (`src/lib/ai/chat-tools.ts`, shared with the cards and mirrored by iOS), stored conversations
under `/api/v3/chat/conversations`, and share images from `/api/v3/share-card/[id]`. `AI_CHAT_MODEL`
picks the model behind "Auto". Tool outputs render as cards (`cards/`), and a highlight opens
`ClippingDetail` (share card, copy, search, ask). REST answers come in the `{ status, msg, data }`
envelope; `chatFetch` unwraps it. See `docs/ai-chat.md`.

## AI Features

Book summaries, passage notes and recommendations stream as structured objects from Claude through
the Vercel AI SDK: `streamText` with `Output.object({ schema })` on the server (`src/server/ai/`),
written out as TanStack AI's AG-UI events, and `useAIObject` on the client (`partial` while writing,
then the finished result). Any signed-in reader can use them; each model call holds credits first
(`holdRun` / `paidRun`, `src/server/ai/charge.ts`, a 402 before any stream) and settles them with the
real usage however it ends, and a stored result replays free (`docs/ai-chat.md`). Schemas shared by both are in
`src/lib/ai/schemas.ts`. Prompts are Markdown in `src/server/ai/prompts/`, inlined by the bundler;
never write prompt text in TypeScript, and try an edit with `pnpm ai:eval`. Results are cached per
reader; a prompt edit invalidates them on its own. The model cites highlights and shelf books by
`ref`, resolved against the context event, so it can never invent a quotation. See `docs/ai.md`.

## SEO and social cards

Every page's `generateMetadata` returns `pageMetadata()` (`src/lib/metadata.ts`): title, description,
canonical, `og:locale`, Open Graph type fields, Twitter card and `noindex` for private pages. Social
cards are `opengraph-image.tsx` files drawn from `src/components/og/` with public-only data from
`src/server/og/data.ts` (cached publicly, so never the viewer's GraphQL context). A segment with its
own card passes `image: 'file'`. `/robots.txt`, `/sitemap.xml` (from the database, at request time)
and JSON-LD (`src/lib/structured-data.ts`) cover crawlers. See `docs/seo.md`.

## Rich Text Editor

The application uses **Tiptap** (a headless editor built on ProseMirror) for rich text editing, replacing the legacy Lexical editor.

### Editor Features

- **Markdown Support**: Bidirectional markdown conversion (read/write)
- **Syntax Highlighting**: Code blocks with Lowlight (supports common languages)
- **Tables**: Resizable table support
- **Typography**: Smart typography transformations
- **Links**: Clickable links with custom styling
- **StarterKit**: Basic formatting (bold, italic, headings, lists, etc.)

### Component Location

- Main component: `src/components/RichTextEditor/index.tsx`
- Tiptap implementation: `src/components/RichTextEditor/TiptapEditor.tsx`
- The editor is for writing only. Show stored Markdown (comments, AI answers, the reading portrait)
  with `Markdown` from `src/components/markdown/markdown.tsx`: Streamdown in the reading room's type,
  loaded as its own chunk. Load the editor with `next/dynamic` (`ssr: false`) where it's used, as
  `comment-composer.tsx` does: Tiptap, ProseMirror and lowlight are ~200 KB gzipped.

### Usage Pattern

```typescript
import CKBaseEditor from '@/components/RichTextEditor'

<CKBaseEditor
  editable={true}
  markdown={initialMarkdown}
  onContentChange={(markdown) => handleUpdate(markdown)}
  className="custom-editor-styles"
/>
```

### Key Configuration

- **Content Type**: Uses markdown as primary format
- **Code Highlighting**: Lowlight with common language support
- **Link Behavior**: Opens on click disabled by default
- **Placeholder**: "Enter some text..." when empty
- **Indentation**: 2 spaces for markdown formatting

### Migration Note

This editor replaced Lexical. The component maintains a legacy interface (`LegacyEditorRef`) for backward compatibility with existing code that used the Lexical API.

## UI Style Guidelines

The UI is built on **`@annatarhe/lake-ui`** (the maintainer's component library) with an
"editorial reading room" look: paper-like, typography-first, calm; the highlights are the hero.

### Components

- Use lake-ui for primitives: `button` (polymorphic via `render={<Link href=… />}`; `buttonStyles()`
  for plain `<a>`), `icon-button`, `menu`, `popover`, `modal`, `sheet`, `confirm-dialog`, `tabs`,
  `nav-tabs`, `segmented-control`, `avatar`, `badge`, `skeleton`, `spinner`, `empty-state`,
  `progress`, `table`, `tooltip`, `kbd`, form fields, `contribution-wall`. Import per component:
  `import Button from '@annatarhe/lake-ui/button'`.
- Fix lake-ui bugs in lake-ui itself (AnnatarHe/lake-ui) and bump it, never with a local patch.
  A hand-made hover popover portals with `@floating-ui/react` and grows from the trigger with
  `anchorOrigin()` (`src/lib/floating.ts`, the same rule as lake-ui's Menu and Popover), as
  `use-hover-popover.ts` does.
- App-level building blocks: `components/layout/{page,page-header,section,callout}`,
  `components/shell/*` (app and marketing shells), `components/clipping/clipping-card` (one card,
  variants `grid|list|compact|feature`), `components/book/*`, `components/user/user-chip`,
  `components/list/{masonry-grid,load-more-footer}`.
- Every route renders inside `<Page width="reading|default|wide">`.
- Inside a page, use the container variants `@page-sm:`/`@page-md:`/`@page-lg:`/`@page-xl:`, not
  `sm:`/`md:`/`lg:`/`xl:`: signed in, the page sits in the workspace panel, which can be far
  narrower than the window (`docs/workspace.md`). Viewport variants are for shells and portals.
- `cn()` from `@/lib/utils` (it re-exports lake-ui's, which understands the lake token classes).

### Tokens (never raw palette classes)

- Colors come from lake-ui's semantic tokens, themed in `src/styles/theme.css`:
  `bg-lake-canvas|surface|surface-raised|surface-muted`, `text-lake-fg|fg-muted|fg-subtle`,
  `border-lake-line|line-strong`, `bg-lake-accent` + `text-lake-accent-fg`, `text-lake-accent-text`
  for links, `bg-lake-accent-soft`, `text-lake-danger|success|warning`, `bg-marker` (highlighter).
- The solid accent is blue-600 (hover blue-700) in both themes, with white text on it
  (`text-lake-accent-fg`). Links use `text-lake-accent-text` (blue-600 light, blue-400 dark).
- Tokens switch with the theme, so no `dark:` variants are needed.
- Radius: `rounded-lake-control` (controls) and `rounded-lake-panel` (cards, dialogs).
  Shadows: `shadow-lake-card`, `shadow-lake-overlay`.

### Typography

- Type roles (`src/styles/theme.css`): `type-display`, `type-title`, `type-heading`, `type-body`,
  `type-quote`, `type-quote-lg`, `type-meta`, `type-eyebrow`. Don't combine a role with `text-*`
  size classes.
- `font-reading` (Literata + LXGW WenKai) for quotes, titles and book names; `font-sans` for UI.
  Literata loads through `next/font` (`src/app/fonts.ts`, upright variable file preloaded, italic
  400 on demand); LXGW WenKai is a CSS import split by unicode-range.

### Icons and the logo

- ClippingKK's own icons are in `src/components/icons/`; use one where it exists and Lucide for plain
  signs (arrows, chevrons, close, check). Type icon props as `IconComponent`. Their highlighter band
  and movement come from `src/styles/icons.css`, set off by the link, button or tab around them, so
  never add hover handlers for them. For a state, change the prop (`CopyIcon done`, `LockIcon open`,
  `SendIcon busy`, `MenuFoldIcon shut`).
- `LogoMark` takes `state` (`working`, `done`) and `progress`. Use it instead of a spinner for AI
  work and imports. See `docs/icons.md`.

### Motion and interaction

- Tokens and utilities live in `src/styles/motion.css`: colour and opacity changes stay 150–250ms on
  `ease-soft`; content arriving with a page uses `motion-rise` (480ms, 14px, staggered by `--i` × 70ms),
  `motion-pop`, `motion-draw` (an SVG stroke with `pathLength="1"`) and `marker-sweep` (the
  highlighter drawn under a word). AI sample answers are written out with `useWrittenText` and a
  `write-caret`. No gradients, glassmorphism, glow or hover lift.
- View transitions go through `src/components/motion/view-transition.tsx`: React's `<ViewTransition>`
  (the App Router's React canary has it; tests on plain React get a passthrough). Wrap a page's own
  content in `<PageTransition>` (in `page.tsx`, not a layout) for the 240ms route crossfade under the
  fixed `ck-header`; name elements that persist across a state change (`ck-seal`, `ck-title`,
  `ck-ai-demo`), and drive the change through `startTransition` or `useDeferredValue`. Plain state
  updates never animate.
- Reduced motion turns every animation and view transition into an instant change (`motion.css`);
  focus rings via `focus-visible:ring-2 focus-visible:ring-lake-ring`.

### Theme

- The `ck-theme` cookie holds `system|light|dark`; an inline script in `<head>` applies it before
  paint (`src/lib/theme.ts`). `useTheme()` in `components/theme/use-theme.ts` reads/sets it.
