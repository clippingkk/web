# AI chat and credits

ClippingKK's front door is a conversation with the reader's own library. The web's `/` and the
iOS app's AI tab talk to the same route, which streams the
[AI SDK](https://ai-sdk.dev) UI message stream. Every AI feature spends from one monthly credit
wallet.

This file is the contract between the web server, the web client, the iOS app and Evonia Gate.
Change it together with the code on every side.

## Model

| Setting               | Default              | Notes                                                                        |
| --------------------- | -------------------- | ---------------------------------------------------------------------------- |
| `AI_CHAT_MODEL`       | `claude-sonnet-5-5`  | What the picker's only choice, **Auto**, resolves to                         |
| `AI_TITLE_MODEL`      | `claude-haiku-5-5`   | Writes a conversation's title after its first answer                         |
| `ANTHROPIC_API_KEY`   | required             | Server only                                                                  |
| `AI_CREDITS_FREE`     | `30`                 | Credits in a Free reader's month                                             |
| `AI_CREDITS_PREMIUM`  | `500`                | Credits in a Premium reader's month                                          |
| `GATE_WEBHOOK_SECRET` | required for refills | `whsec_…`, the secret of the Gate webhook endpoint that points at ClippingKK |

Clients send `model: "auto"`; the server ignores anything else for now. The model id is never sent
to a client.

## Credits

**1 credit = $0.01 of model cost.** The server keeps money as micro-USD (`10 000 µ$` = 1 credit)
and sends only whole credits to clients. A reader never sees a dollar amount.

Cost of one run = Σ over its steps of `input × in + cacheRead × read + cacheWrite × write + output × out`,
with the per-million-token prices in `src/server/ai/pricing.ts`. An unknown model id fails closed.

### Periods

A reader's balance lives in the current **credit period** (`ai_credit_periods`): `granted`, `used`
and `held`, all in micro-USD. Remaining = granted − used − held. There is at most one current
period per reader, and balances never carry over into the next one.

| Plan                                                       | When a period starts                                                                                                   | Length                                          | Credits |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------- |
| Premium, paid through Stripe                               | **When Stripe's `invoice.paid` reaches ClippingKK through Gate's webhook**                                             | The invoice's billing period, at most one month | 500     |
| Premium, paid through the App Store                        | When ClippingKK records a new App Store transaction (a purchase or renewal, from the app or from Apple's notification) | The transaction's period, at most one month     | 500     |
| Premium on a yearly plan, or a grant with no payment event | On first use, then every month after the last period ended                                                             | One month, never past `premiumEndAt`            | 500     |
| Free                                                       | On first use in a calendar month (UTC)                                                                                 | To the 1st of next month                        | 30      |

- A payment always starts a fresh period at once: the old period ends at that moment, unspent
  credits included. A Free reader who pays mid-month gets 500 straight away.
- A payment is applied once: periods are unique on `(source, source_ref)` (the Stripe invoice id or
  the App Store transaction id).
- A Premium period opened on first use (for example, the app asked before Gate's webhook arrived)
  is **adopted** by a payment that lands within 24 hours of it: the payment becomes that period's
  source and sets its end, and what was spent stays spent. Without this a reader would get 1 000
  credits for one payment.
- When the current period ends and the reader is still Premium, the next one starts where the last
  ended (one month, capped at `premiumEndAt`). Otherwise a Free period starts.

### Hold and settle

Every run is one `ai_usage` row:

1. **Hold.** Before the model starts, the route holds `min(remaining, 25 credits)`. With less than
   1 credit remaining the request is refused with `402 CREDITS_EXHAUSTED` and nothing runs.
2. **Settle.** When the run ends (finished, stopped by the reader or failed) the real cost is moved
   from `held` to `used` and the rest of the hold is freed. A run may cost more than its hold; the
   balance then shows 0, never less.
3. **Release.** A hold older than 10 minutes that never settled (a crashed process) is released by
   the next request of the same reader.

A failed run that produced no output costs nothing. Opening a stored answer, a stored book summary
or a share card is free.

The book summary, passage note and recommendations routes (`/api/v2/ai/*`) and the GraphQL fields
`personalityByAI` (reading portrait) and `aiEnhanceComment` (comment rewrite) spend from the same
wallet ([`ai.md`](./ai.md)). They no longer require Premium; they require a signed-in reader with
credits. A stored result replays without holding anything.

## HTTP API

Every endpoint takes the `ck-session` cookie or `Authorization: Bearer ck_ios_…`. Errors are the
usual JSON `{ status, msg, error, code }`; the codes below are the ones clients act on.

### `POST /api/v3/chat`

```jsonc
{
  "id": "6f1c…", // the conversation id, a UUID the client makes for a new chat
  "trigger": "submit-message", // or "regenerate-message"
  "message": {
    // the new user message; omitted for "regenerate-message"
    "id": "msg_…", // client-made, unique
    "role": "user",
    "parts": [
      { "type": "text", "text": "What did I highlight about solitude?" },
      { "type": "data-ref", "data": { "kind": "clipping", "id": 123 } }, // optional, see below
    ],
  },
  "model": "auto",
  "timeZone": "Asia/Shanghai", // optional, IANA; dates in answers use it
}
```

- `data-ref` attaches what the reader is looking at: `{ "kind": "clipping", "id": number }` or
  `{ "kind": "book", "doubanId": string }`. The server reads the row itself; a ref the reader cannot
  see is dropped.
- `regenerate-message` drops the conversation's last assistant message and answers its last user
  message again.
- A text part may hold at most 4 000 characters.

Responses:

| Status                  | Body                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| 200                     | The UI message stream (below), `content-type: text/event-stream`, header `x-vercel-ai-ui-message-stream: v1` |
| 400 `BAD_REQUEST`       | Malformed body                                                                                               |
| 401 `UNAUTHORIZED`      | Not signed in                                                                                                |
| 402 `CREDITS_EXHAUSTED` | No credits. Extra fields: `plan` (`free` \| `premium`), `resetsAt` (ISO or null)                             |
| 404 `NOT_FOUND`         | The conversation belongs to someone else                                                                     |
| 429 `RATE_LIMITED`      | More than 20 requests a minute                                                                               |
| 503 `AI_UNAVAILABLE`    | The model provider or Gate is down; nothing was charged                                                      |

### The stream

Server-Sent Events, one JSON object per `data:` line, ending with `data: [DONE]`. A client reads
these chunk types and ignores any other:

| Chunk                        | Fields                               | Meaning                                                                                                                 |
| ---------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `start`                      | `messageId`, `messageMetadata?`      | The assistant message begins                                                                                            |
| `start-step` / `finish-step` |                                      | One model call (the tool loop makes several)                                                                            |
| `text-start`                 | `id`                                 | A text part begins                                                                                                      |
| `text-delta`                 | `id`, `delta`                        | Append `delta` to that text part                                                                                        |
| `text-end`                   | `id`                                 | The text part is complete                                                                                               |
| `tool-input-start`           | `toolCallId`, `toolName`             | A tool call begins: show its progress chip                                                                              |
| `tool-input-delta`           | `toolCallId`, `inputTextDelta`       | Ignore                                                                                                                  |
| `tool-input-available`       | `toolCallId`, `toolName`, `input`    | The call's arguments                                                                                                    |
| `tool-output-available`      | `toolCallId`, `output`               | The tool's result: draw its card                                                                                        |
| `tool-output-error`          | `toolCallId`, `errorText`            | The tool failed: show a quiet notice                                                                                    |
| `message-metadata`           | `messageMetadata`                    | Metadata update                                                                                                         |
| `data-title`                 | `data: { title }`, `transient: true` | A new conversation's title, once, before `finish`; not stored on the message                                            |
| `finish`                     | `finishReason?`, `messageMetadata?`  | The message is complete                                                                                                 |
| `error`                      | `errorText`                          | The run failed; show "The answer stopped before it finished. No credits were used." when `messageMetadata.credits` is 0 |

Message metadata (`messageMetadata`, also stored as the message's `metadata`):

```jsonc
{ "createdAt": "2026-12-16T07:30:00.000Z", "credits": 2, "remaining": 410 }
```

`credits` and `remaining` arrive with `finish`. `credits` is whole credits, at least 1 for any run
that cost something.

### Stored messages

A stored message is the AI SDK `UIMessage`: `{ id, role, metadata, parts }`. Parts are:

- `{ "type": "text", "text": "…" }`
- `{ "type": "step-start" }` (ignore)
- `{ "type": "data-ref", "data": { … } }` (user messages, see above)
- Tool parts: `{ "type": "tool-<name>", "toolCallId", "state", "input", "output"?, "errorText"? }`
  where `state` is `output-available` or `output-error` once stored.

### Conversations

| Endpoint                                 | Request                      | Response `data`                                                                             |
| ---------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/v3/chat/conversations?cursor=` |                              | `{ items: [{ id, title, lastMessageAt, createdAt }], nextCursor }`, newest first, 30 a page |
| `GET /api/v3/chat/conversations/:id`     |                              | `{ id, title, lastMessageAt, createdAt, messages: UIMessage[] }`                            |
| `PATCH /api/v3/chat/conversations/:id`   | `{ "title": string(1…120) }` | `{ id, title }`                                                                             |
| `DELETE /api/v3/chat/conversations/:id`  |                              | `{ id }`                                                                                    |

`title` is null until the first answer has one.

### Credits

| Endpoint                            | Response `data`                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v3/credits`               | `{ plan, granted, used, remaining, periodStart, resetsAt }`, whole credits; `resetsAt` is when this period ends                                                                                                                                                                                                              |
| `GET /api/v3/credits/usage?cursor=` | `{ items: [{ id, at, feature, title, credits }], nextCursor }`, newest first; `feature` is `chat`, `book-summary`, `passage-note`, `recommendations`, `reading-portrait` or `comment-rewrite`; `title` is the conversation's or the book's (the portrayed reader's name for `reading-portrait`; empty for `recommendations`) |

## Tools and their cards

The model answers with prose and calls tools to read the library. A client draws each tool's
**output** as a card; quotations on a card always come from the database, never from the model.
Schemas live in `src/lib/ai/chat-tools.ts` (zod), shared by the route and the web cards; iOS
mirrors them as `Codable` types.

Shared shapes:

```ts
type ChatClipping = {
  id: number
  content: string
  pageAt: string // location as exported by the device
  createdAt: string | null // ISO
  visible: boolean // public
  book: {
    title: string
    doubanId: string | null
    author: string | null
    cover: string | null
  }
  owner: { id: number; name: string; avatar: string; domain: string | null }
  url: string // absolute link to the clipping page
}

type ChatBook = {
  doubanId: string
  title: string
  author: string | null
  cover: string | null
  rating: number | null // Douban, 0–10
  clippingsCount: number // the reader's highlights in it
  lastReadingAt: string | null
  url: string // the reader's page for the book
}

type ChatReader = {
  id: number
  name: string
  avatar: string
  domain: string | null
  publicCount: number // their public highlights in the book (or in all, without a book)
  url: string
}
```

| Tool                | Input                                                                                               | Output                                                                                               | Card         |
| ------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------ |
| `search_clippings`  | `{ query?, doubanId?, bookTitle?, from?, to?, scope: "mine" \| "public" = "mine", limit ≤ 20 = 8 }` | `{ total, scope, query, items: ChatClipping[] }`                                                     | ClippingList |
| `get_clipping`      | `{ id }`                                                                                            | `ChatClipping`                                                                                       | ClippingCard |
| `list_books`        | `{ limit ≤ 30 = 12 }`                                                                               | `{ total, items: ChatBook[] }`                                                                       | Shelf        |
| `get_book`          | `{ doubanId }`                                                                                      | `ChatBook & { press, pubdate, summary, tags: string[], startReadingAt, commentCount }`               | BookCard     |
| `find_readers`      | `{ doubanId? , clippingId? }`                                                                       | `{ items: ChatReader[] }`                                                                            | ReaderList   |
| `get_reading_stats` | `{ year?, granularity: "month" \| "day" = "month" }`                                                | `{ year, total, buckets: [{ label, count }] }`                                                       | StatsCard    |
| `get_yearly_report` | `{ year }`                                                                                          | `{ year, books, highlights, busiestDay: { date, count } \| null, topBooks: ChatBook[], wrappedUrl }` | WrappedCard  |
| `make_share_card`   | `{ clippingId, style: "paper" \| "ink" \| "marker" = "paper", note? ≤ 140 }`                        | `{ clipping: ChatClipping, style, note, imageUrl, pageUrl }`                                         | SharePreview |
| `recommend_books`   | `{ picks: [{ title, author?, reason, becauseOf? }] ≤ 5 }`                                           | `{ picks: [{ title, author, cover, doubanId, rating, reason, becauseOf: ChatClipping \| null }] }`   | BookPicks    |

- `search_clippings` with `scope: "public"` searches every reader's public highlights.
- `get_clipping` returns the reader's own highlight or any public one.
- `make_share_card`'s `imageUrl` is `/api/v3/share-card/:id?style=&note=`, a PNG the web renders
  (signed-in owner, or a public highlight). iOS draws its own poster with `SharePosterSheet`.
- `recommend_books` resolves each pick against Wenqu; `becauseOf` is a clipping id the model saw,
  read back from the database.
- Clients key cards by tool name and must skip a tool they don't know.

## Signed out on `/`

1. Enter (or the send button) saves `localStorage["ck:pending-ask"] = { text, model, at }` and
   shows "Question saved on this device" with **Sign in to ask**, which goes to
   `authHref("/?ask=1")`.
2. Back on `/` signed in, a saved question less than 24 hours old starts a new conversation at once,
   and the key is cleared. An older one goes back into the box unsent.

## Gate webhooks (refills)

Gate receives Stripe's webhook, so it forwards payments to ClippingKK as signed webhooks
([Standard Webhooks](https://www.standardwebhooks.com)).

- **Endpoint.** In Gate, add a webhook endpoint to the ClippingKK project's environment with URL
  `https://clippingkk.annatarhe.com/api/billing/gate/webhooks` and the event
  `billing.invoice.paid`. Put the secret Gate shows once into `GATE_WEBHOOK_SECRET`.
- **Request.** `POST` with `content-type: application/json` and the headers `webhook-id`,
  `webhook-timestamp` (Unix seconds) and `webhook-signature` (`v1,<base64>`: HMAC-SHA256 of
  `{webhook-id}.{webhook-timestamp}.{body}` keyed with the base64-decoded part of the secret after
  `whsec_`; several space-separated signatures may be sent during a rotation).
- **Body.**

```jsonc
{
  "id": "6b0f…", // the event id, the same on every retry
  "type": "billing.invoice.paid",
  "createdAt": "2026-12-16T07:30:00.000Z",
  "projectId": "…",
  "environmentId": "…",
  "data": {
    "subjectId": "…", // the Gate subject; ClippingKK's users.gate_user_id
    "planKey": "premium", // null when no plan matches the invoice's price
    "entitlements": { "premium": true },
    "stripeInvoiceId": "in_…",
    "stripeSubscriptionId": "sub_…", // or null
    "billingReason": "subscription_cycle", // Stripe's billing_reason, or null
    "amountPaidMinor": 600,
    "currency": "usd",
    "livemode": true,
    "paidAt": "2026-12-16T07:29:58.000Z",
    "periodStart": "2026-12-16T07:29:41.000Z", // the invoice's subscription period, or null
    "periodEnd": "2027-01-16T07:29:41.000Z",
  },
}
```

- **ClippingKK's answer.** 2xx once the refill is stored or the event is not for it (an unknown
  subject, another plan); 401 for a bad signature or a timestamp more than 5 minutes off; 5xx to be
  retried. Gate retries with backoff for about a day.
