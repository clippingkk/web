# AI features

Three features write about a reader's library. Each one renders as designed typography, not as a
block of model text, and fills in field by field while the model writes. They run on Claude through
the Vercel AI SDK (`ai`, `@ai-sdk/anthropic`) and any signed-in reader can use them: every model call
is paid from the reader's AI credits ([`ai-chat.md`](./ai-chat.md#credits)), and a stored result is
free.

| Feature         | Where                              | Route                        | Output schema           |
| --------------- | ---------------------------------- | ---------------------------- | ----------------------- |
| Book summary    | Book page, for the book's owner    | `/api/v2/ai/book`            | `bookSummarySchema`     |
| Passage note    | Clipping page                      | `/api/v2/ai/passage`         | `passageNoteSchema`     |
| Recommendations | "What to read next" on the library | `/api/v2/ai/recommendations` | `recommendationsSchema` |

`personalityByAI`, `aiEnhanceComment` and `Clipping.aiSummary` in GraphQL use the same prompts and
model code and still return text. The web and the iOS app call the REST routes.

## How a result is made

1. **The client sends ids, not content.** `useAIObject` posts the AG-UI envelope with `forwardedProps`
   such as `{ bookId, force }`. The server loads the highlights and book details itself, so a reader
   cannot put anything else into a prompt or a stored result.
2. **`resultStream` looks for a stored result.** A hit replays as the same events a live run ends
   with, so the client handles one shape. A replay holds no credits and needs no API key. A page view
   reads the store directly and never calls the model.
3. **On a miss it holds credits, then calls the model.** `holdRun` (`src/server/ai/charge.ts`) holds
   credits before the first event, so a reader with less than a credit left gets a JSON
   `402 CREDITS_EXHAUSTED` (and an unconfigured server a `503 AI_UNAVAILABLE`) instead of a stream:
   the route reads the stream's first event before it answers. Then `streamAIObject` runs
   `streamText` with `Output.object({ schema })`. The AI SDK validates the finished object against
   the schema before `structured-output.complete` is sent, and only that object is stored.
4. **The credits are settled however the run ends.** Each step's token usage is added up; when the
   stream ends, fails or the reader leaves, a run that used tokens is charged for them
   (`settleCredits`) and one that used none frees its hold (`releaseHold`). A reply that fails the
   schema still used tokens, so it is charged like a chat answer that stopped.
5. **`useChat` parses the JSON as it arrives.** `partial` drives the view while the model writes.

The stream is TanStack AI's AG-UI shape, written by `streamAIObject` so the clients need no change:

1. `RUN_STARTED`, then the `clippingkk.ai.context` custom event;
2. the `structured-output.start` custom event, `TEXT_MESSAGE_START`, a `TEXT_MESSAGE_CONTENT` for each
   piece of JSON and `TEXT_MESSAGE_END`;
3. the `structured-output.complete` custom event (`{ object, raw, messageId }`) and `RUN_FINISHED`,
   or `RUN_ERROR` in their place.

Only the model's text is sent; its thinking never is.

## Model call

`src/server/ai/call-settings.ts` holds what every call shares, and `pnpm ai:eval` uses it too:

- The model is `AI_CHAT_MODEL` (`chatModel()`, Claude Sonnet 5.5 by default), which must have a
  price in `pricing.ts`.
- `providerOptions.anthropic`: `effort: 'low'`, `fallbacks: 'default'` (a refusal is retried on the
  model Anthropic picks for its category) and `structuredOutputMode: 'outputFormat'`. No prompt
  caching: a one-shot result is only read back by a Regenerate within minutes, so a cache write
  (1.25× input) would mostly cost more. Chat, which resends the conversation every turn, caches.
  The JSON comes from Claude's native structured output, not a forced tool, which Sonnet 5.5
  refuses.
- The prompt's instructions go as system messages and the reader data as one user message, at most
  8,000 output tokens (thinking included), one retry and a 120-second limit.

The GraphQL fields hold and settle the same way through `paidRun`: `reading-portrait` and
`comment-rewrite` in the usage history, beside `book-summary`, `passage-note` and `recommendations`.
They answer `CREDITS_EXHAUSTED` (HTTP 402) when the credits ran out, and an empty string for any other
failure, as before.

## Grounding

The model never writes a quotation. It cites highlights and shelf books by a short `ref`, and the
server sends what each `ref` means in a `clippingkk.ai.context` event before the first word. A `ref`
that matches nothing simply renders no quote. Recommended books show a cover and rating only when
Wenqu has a book with that title and author (`findRecommendedBook`); otherwise they get a plain cover.

## Prompts

Prompts are Markdown files in `src/server/ai/prompts/`. `voice.md` goes first on every request, then
the feature's own file. `index.ts` imports them with `with { type: 'text' }`, which Turbopack inlines
into the server bundle, so nothing reads them from disk in production. Vitest does the same through a
small plugin in `vitest.config.ts`.

To change one:

1. Edit the Markdown. Instructions for a field belong here, not in the Zod schema: a length limit in
   the schema would fail a whole paid run over one long sentence.
2. Run `pnpm ai:eval`, or `pnpm ai:eval book-zh,recs-en` for some cases, and read what it writes. It
   uses public-domain text and costs a few cents. It needs `ANTHROPIC_API_KEY`; `AI_CHAT_MODEL`
   picks another model.
3. Deploy. `promptVersions` hashes the text into every result's fingerprint, so readers get the new
   writing on their next visit. Editing `voice.md` regenerates everything once.

`{{name}}` fills a placeholder. A placeholder with no value throws rather than reaching the model.

## Caching

Results live in Redis for 30 days, keyed per reader. A result counts only when its fingerprint
matches.

| Feature         | Key                                           | Fingerprint                        |
| --------------- | --------------------------------------------- | ---------------------------------- |
| Book summary    | `ai:book-summary:v2:{user}:{book}`            | The prompt and sampled highlights  |
| Passage note    | `ai:passage-note:v2:{user}:{clipping}:{lang}` | The prompt and passage text        |
| Recommendations | `ai:recommendations:v2:{user}:{lang}`         | The prompt and the 12 shelf titles |

Another highlight in a book already on the shelf keeps the recommendations, and a new book changes
them. Asking again (`force`) sends the previous picks as `avoid`, so the reader gets different books.
A cache failure costs a regeneration, never the result.

## Failure and privacy

- The browser gets one generic `RUN_ERROR` (`AI_GENERATION_FAILED`). Provider text can quote a key
  prefix, a request id or the raw reply, so `streamAIObject` drops it and logs only the provider's
  error type. Look for `AI provider returned an error` and its `error.type`, such as
  `authentication_error`, `overloaded_error`, `invalid_output` (a reply that failed the schema) or
  `timeout`.
- Failures before the stream opens are JSON with their own status: `401 UNAUTHORIZED` signed out,
  `402 CREDITS_EXHAUSTED` (with `plan` and `resetsAt`), `503 AI_UNAVAILABLE`, `404` when there is
  nothing to write about.
- The AI SDK's own telemetry is off for these calls, so no integration can record the prompt or the
  reply. Ours records counts and outcomes, never a reader's text. `ai.result` covers a request and
  `ai.generate` a model call, with `app.ai.results` (outcomes include `no_credits`),
  `app.ai.generations` and `llm.tokens.*`.
