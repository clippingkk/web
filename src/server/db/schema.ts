import { sql } from 'drizzle-orm'
import {
  bigint,
  bigserial,
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

/**
 * PGroonga full-text index options (docs/database.md). Bigrams for every script,
 * Latin letters and digits included, so every search term matches as a substring,
 * the way the `ILIKE '%term%'` search it replaced did.
 */
const PGROONGA_SEARCH = { tokenizer: "'TokenBigramSplitSymbolAlphaDigit'" }

const id = () => bigserial('id', { mode: 'number' }).primaryKey()
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
const int = (name: string) => bigint(name, { mode: 'number' })

export const users = pgTable(
  'users',
  {
    id: id(),
    gateUserId: varchar('gate_user_id', { length: 255 }),
    gateProvisionedAt: timestamp('gate_provisioned_at', { withTimezone: true }),
    name: varchar('name', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    phone: varchar('phone', { length: 255 }).notNull().default(''),
    pwd: varchar('pwd', { length: 255 }).notNull(),
    avatar: varchar('avatar', { length: 1024 }).notNull().default(''),
    checked: boolean('checked').notNull(),
    bio: varchar('bio', { length: 2048 }).notNull().default(''),
    domain: varchar('domain', { length: 255 }).notNull().default(''),
    stripeCustomerId: varchar('stripe_customer_id', { length: 255 })
      .notNull()
      .default(''),
    premiumEndAt: timestamp('premium_end_at', { withTimezone: true }),
    // StoreKit's `appAccountToken`: ties an App Store purchase to this account.
    appAccountToken: uuid('app_account_token'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('users_email_key').on(table.email),
    uniqueIndex('users_gate_user_id_key').on(table.gateUserId),
    uniqueIndex('users_app_account_token_key').on(table.appAccountToken),
    // Serves `userMatches` (src/server/db/search.ts); keep the expressions identical.
    index('users_search_pgroonga')
      .using(
        'pgroonga',
        sql`(array[${table.name}::text, ${table.domain}::text])`
      )
      .with(PGROONGA_SEARCH),
  ]
)

export const clippings = pgTable(
  'clippings',
  {
    id: id(),
    title: varchar('title', { length: 1024 }).notNull(),
    content: text('content').notNull(),
    bookId: varchar('book_id', { length: 255 }).notNull().default(''),
    pageAt: varchar('page_at', { length: 255 }).notNull().default(''),
    dataId: varchar('data_id', { length: 255 }).notNull(),
    seq: int('seq').notNull().default(0),
    createdBy: int('created_by').notNull(),
    visible: boolean('visible').notNull().default(true),
    nouns: jsonb('nouns').$type<number[]>().notNull().default([]),
    source: int('source').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('clipping_data_iduq').on(table.dataId),
    index('clippings_created_by_idx').on(table.createdBy),
    index('clippings_book_id_idx').on(table.bookId),
    // Serves `clippingMatches` (src/server/db/search.ts); keep the expressions identical.
    index('clippings_search_pgroonga')
      .using('pgroonga', sql`(array[${table.title}::text, ${table.content}])`)
      .with(PGROONGA_SEARCH),
  ]
)

export const collections = pgTable('collections', {
  id: id(),
  clipId: int('clip_id').notNull(),
  userId: int('user_id').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const comments = pgTable('comments', {
  id: id(),
  belongsTo: int('belongs_to').notNull(),
  createdBy: int('created_by').notNull(),
  content: text('content').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  replyTo: int('reply_to').notNull().default(-1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
})

// One discussion per book, shared by every reader's page for it. `bookId` is
// the Douban id, the same value as `clippings.book_id`. See
// docs/book-comments.md.
export const bookComments = pgTable(
  'book_comments',
  {
    id: id(),
    bookId: varchar('book_id', { length: 255 }).notNull(),
    createdBy: int('created_by').notNull(),
    content: text('content').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('book_comments_book_id_id_idx').on(table.bookId, table.id),
    index('book_comments_created_by_idx').on(table.createdBy),
  ]
)

export const devices = pgTable('devices', {
  id: id(),
  deviceId: varchar('device_id', { length: 255 }).notNull(),
  deviceName: varchar('device_name', { length: 255 }).notNull(),
  appVersion: varchar('app_version', { length: 255 }).notNull(),
  iosDeviceToken: varchar('ios_device_token', { length: 255 }).notNull(),
  os: varchar('os', { length: 32 }).notNull(),
  osVersion: varchar('os_version', { length: 255 }).notNull(),
  userId: int('user_id').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const externalAccounts = pgTable(
  'external_accounts',
  {
    id: id(),
    userId: int('user_id').notNull(),
    wechatOpenId: varchar('wechat_openid', { length: 255 })
      .notNull()
      .default(''),
    wechatUnionId: varchar('wechat_unionid', { length: 255 })
      .notNull()
      .default(''),
    githubAccessToken: varchar('github_access_token', { length: 1024 })
      .notNull()
      .default(''),
    appleUnique: varchar('apple_unique', { length: 255 }).notNull().default(''),
  },
  (table) => [
    uniqueIndex('external_accounts_user_id_key').on(table.userId),
    uniqueIndex('external_accounts_apple_unique_key')
      .on(table.appleUnique)
      .where(sql`${table.appleUnique} <> ''`),
  ]
)

export type NftItem = {
  token_address: string
  token_id: string
  owner_of: string
  block_number: string
  block_number_minted: string
  token_hash: string
  amount: string
  contract_type: string
  name: string
  symbol: string
  token_uri: string
  metadata: string
  last_token_uri_sync: string
  last_metadata_sync: string
}

export const nfts = pgTable(
  'nfts',
  {
    id: id(),
    address: varchar('address', { length: 255 }).notNull(),
    owner: int('owner').notNull(),
    chain: varchar('chain', { length: 32 }).notNull(),
    nfts: jsonb('nfts').$type<NftItem[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('nfts_address_chain_key').on(table.address, table.chain),
  ]
)

export const nouns = pgTable('nouns', {
  id: id(),
  noun: varchar('noun', { length: 64 }).notNull(),
  bookId: varchar('book_id', { length: 255 }).notNull().default(''),
  clippingId: int('clipping_id').notNull().default(-1),
  content: text('content').notNull().default(''),
  updaters: jsonb('updaters').$type<number[]>().notNull().default([]),
  scope: int('scope').notNull().default(0),
  userNouns: int('user_nouns'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const orders = pgTable('orders', {
  id: id(),
  orderId: varchar('order_id', { length: 255 }).notNull(),
  sku: varchar('sku', { length: 255 }).notNull(),
  subscriptionId: varchar('subscription_id', { length: 255 })
    .notNull()
    .default(''),
  stripeCustomerId: varchar('stripe_customer_id', { length: 255 }).notNull(),
  orderCreatedAt: timestamp('order_created_at', {
    withTimezone: true,
  }).defaultNow(),
  amount: real('amount').notNull(),
  currency: varchar('currency', { length: 32 }).notNull(),
  userOrders: int('user_orders'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const reactions = pgTable('reactions', {
  id: id(),
  symbol: varchar('symbol', { length: 255 }).notNull(),
  creator: int('creator').notNull(),
  target: int('target').notNull().default(0),
  targetId: int('target_id').notNull().default(-1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
})

export const userConnects = pgTable(
  'user_connects',
  {
    id: id(),
    owner: int('owner').notNull(),
    target: int('target').notNull(),
    connectType: int('connect_type').notNull().default(0),
    reason: varchar('reason', { length: 255 }).notNull().default('user will'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('user_connects_owner_target_connect_type_key').on(
      table.owner,
      table.target,
      table.connectType
    ),
  ]
)

export const web3Addresses = pgTable(
  'web3_addresses',
  {
    id: id(),
    address: varchar('address', { length: 255 }).notNull(),
    userAddress: int('user_address'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('web3_addresses_address_key').on(table.address)]
)

export const webHooks = pgTable(
  'web_hooks',
  {
    id: id(),
    owner: int('owner').notNull(),
    step: int('step').notNull(),
    hookUrl: varchar('hook_url', { length: 2048 }).notNull(),
  },
  (table) => [
    uniqueIndex('web_hooks_owner_step_key').on(table.owner, table.step),
  ]
)

export const webHookRecords = pgTable('web_hook_records', {
  id: id(),
  requestMethod: varchar('request_method', { length: 16 })
    .notNull()
    .default('GET'),
  requestUrl: varchar('request_url', { length: 2048 }).notNull(),
  requestHeaders: jsonb('request_headers')
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  requestBody: text('request_body').notNull().default(''),
  requestIp: varchar('request_ip', { length: 255 }).notNull().default(''),
  responseStatus: int('response_status').notNull().default(0),
  responseHeaders: text('response_headers').notNull().default('{}'),
  responseBody: text('response_body').notNull().default(''),
  startTime: timestamp('start_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  endTime: timestamp('end_time', { withTimezone: true }).notNull().defaultNow(),
  errorMessage: varchar('error_message', { length: 2048 })
    .notNull()
    .default(''),
  webHookRecords: int('web_hook_records'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export type User = typeof users.$inferSelect
export type Clipping = typeof clippings.$inferSelect
export type Comment = typeof comments.$inferSelect
export type BookComment = typeof bookComments.$inferSelect
export type Noun = typeof nouns.$inferSelect
export type Reaction = typeof reactions.$inferSelect

// Transactional outbox: disabling access and scheduling deletion commit together.
export const accountDeletions = pgTable('account_deletions', {
  userId: int('user_id').primaryKey(),
  gateUserId: varchar('gate_user_id', { length: 255 }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: createdAt(),
})

export const accountRecoveryAudit = pgTable('account_recovery_audit', {
  id: id(),
  userId: int('user_id').notNull(),
  gateUserId: varchar('gate_user_id', { length: 255 }).notNull(),
  ticket: varchar('ticket', { length: 255 }).notNull(),
  operator: varchar('operator', { length: 255 }).notNull(),
  createdAt: createdAt(),
})

// Personal access tokens for the MCP server. Only the sha256 of a token is
// stored; `prefix` is the part shown back to the reader to tell tokens apart.
export const mcpTokens = pgTable(
  'mcp_tokens',
  {
    id: id(),
    userId: int('user_id').notNull(),
    name: varchar('name', { length: 64 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    prefix: varchar('prefix', { length: 16 }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('mcp_tokens_token_hash_key').on(table.tokenHash),
    index('mcp_tokens_user_id_idx').on(table.userId),
  ]
)

export type McpToken = typeof mcpTokens.$inferSelect

// One row per App Store subscription (its `originalTransactionId`), holding the
// latest state Apple has signed. The reader's Gate grant is derived from these.
export const appleSubscriptions = pgTable(
  'apple_subscriptions',
  {
    originalTransactionId: varchar('original_transaction_id', {
      length: 64,
    }).primaryKey(),
    userId: int('user_id').notNull(),
    productId: varchar('product_id', { length: 255 }).notNull(),
    environment: varchar('environment', { length: 16 }).notNull(),
    latestTransactionId: varchar('latest_transaction_id', {
      length: 64,
    }).notNull(),
    appAccountToken: uuid('app_account_token'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    gracePeriodExpiresAt: timestamp('grace_period_expires_at', {
      withTimezone: true,
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    autoRenew: boolean('auto_renew').notNull().default(true),
    transactionSignedAt: timestamp('transaction_signed_at', {
      withTimezone: true,
    }).notNull(),
    renewalSignedAt: timestamp('renewal_signed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('apple_subscriptions_user_id_idx').on(table.userId)]
)

export type AppleSubscription = typeof appleSubscriptions.$inferSelect

// Sender addresses a reader receives Kindle notebook exports from (see
// docs/email-import.md). A row is pending until the reader enters the code
// mailed to the address; only verified rows import, and only one reader can
// hold a verified address. The code is stored as its sha256.
export const emailBindings = pgTable(
  'email_bindings',
  {
    id: id(),
    userId: int('user_id').notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    codeHash: varchar('code_hash', { length: 64 }),
    codeExpiresAt: timestamp('code_expires_at', { withTimezone: true }),
    codeAttempts: int('code_attempts').notNull().default(0),
    lastImportedAt: timestamp('last_imported_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('email_bindings_user_id_email_key').on(
      table.userId,
      table.email
    ),
    uniqueIndex('email_bindings_verified_email_key')
      .on(table.email)
      .where(sql`${table.verifiedAt} is not null`),
  ]
)

export type EmailBinding = typeof emailBindings.$inferSelect

// Notes a reader typed in Kindle, imported from notebook exports. `clippingId`
// is the highlight the note follows in the export, when there is one.
export const readerNotes = pgTable(
  'reader_notes',
  {
    id: id(),
    userId: int('user_id').notNull(),
    clippingId: int('clipping_id'),
    title: varchar('title', { length: 1024 }).notNull(),
    pageAt: varchar('page_at', { length: 255 }).notNull().default(''),
    content: text('content').notNull(),
    dataId: varchar('data_id', { length: 64 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('reader_notes_data_id_key').on(table.dataId),
    index('reader_notes_user_id_idx').on(table.userId),
  ]
)

export type ReaderNote = typeof readerNotes.$inferSelect

// Every email the import address received and what became of it (see
// docs/email-import.md). `userId` is the reader whose verified address sent
// it; mail from anyone else has none and only administrators see it. Rows are
// kept until the reader deletes their account.
export const inboundEmails = pgTable(
  'inbound_emails',
  {
    id: id(),
    emailId: varchar('email_id', { length: 128 }).notNull(),
    userId: int('user_id'),
    sender: varchar('sender', { length: 255 }).notNull().default(''),
    subject: varchar('subject', { length: 512 }).notNull().default(''),
    status: varchar('status', { length: 32 }).notNull(),
    detail: varchar('detail', { length: 255 }),
    dmarc: varchar('dmarc', { length: 16 }),
    books: jsonb('books').$type<string[]>().notNull().default([]),
    highlights: int('highlights').notNull().default(0),
    clippingsCreated: int('clippings_created').notNull().default(0),
    notesCreated: int('notes_created').notNull().default(0),
    attempts: int('attempts').notNull().default(1),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('inbound_emails_email_id_key').on(table.emailId),
    index('inbound_emails_user_id_received_at_idx').on(
      table.userId,
      table.receivedAt
    ),
    index('inbound_emails_unverified_received_at_idx')
      .on(table.receivedAt)
      .where(sql`${table.userId} is null`),
    index('inbound_emails_unverified_sender_idx')
      .on(table.sender)
      .where(sql`${table.userId} is null`),
  ]
)

export type InboundEmail = typeof inboundEmails.$inferSelect

// AI chat (docs/ai-chat.md). A conversation is one thread with the reader's
// library; its id is the AI SDK chat id, made by the client for a new chat.
export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: uuid('id').primaryKey(),
    userId: int('user_id').notNull(),
    title: varchar('title', { length: 120 }),
    model: varchar('model', { length: 32 }).notNull().default('auto'),
    messageCount: int('message_count').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('ai_conversations_user_id_last_message_at_idx')
      .on(table.userId, table.lastMessageAt)
      .where(sql`${table.deletedAt} is null`),
  ]
)

export type AiConversation = typeof aiConversations.$inferSelect

// The messages of a conversation as the AI SDK's UIMessage: `parts` replays
// exactly what streamed, tool outputs included. `id` is the SDK's message id,
// unique within its conversation.
export const aiMessages = pgTable(
  'ai_messages',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    id: varchar('id', { length: 64 }).notNull(),
    userId: int('user_id').notNull(),
    seq: int('seq').notNull(),
    role: varchar('role', { length: 16 }).notNull(),
    parts: jsonb('parts').$type<unknown[]>().notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.id] }),
    uniqueIndex('ai_messages_conversation_id_seq_key').on(
      table.conversationId,
      table.seq
    ),
    index('ai_messages_user_id_idx').on(table.userId),
  ]
)

export type AiMessage = typeof aiMessages.$inferSelect

// A reader's AI credits for one period, in micro-USD (10 000 = 1 credit).
// Free periods run to the end of the UTC month; a payment (`source` stripe or
// apple, `sourceRef` the invoice or transaction) starts a Premium one. The
// current period is the latest whose [periodStart, periodEnd) holds now.
export const aiCreditPeriods = pgTable(
  'ai_credit_periods',
  {
    id: id(),
    userId: int('user_id').notNull(),
    plan: varchar('plan', { length: 16 }).notNull(),
    source: varchar('source', { length: 16 }).notNull(),
    sourceRef: varchar('source_ref', { length: 128 }),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    grantedMicros: int('granted_micros').notNull(),
    usedMicros: int('used_micros').notNull().default(0),
    heldMicros: int('held_micros').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('ai_credit_periods_user_id_period_start_idx').on(
      table.userId,
      table.periodStart
    ),
    uniqueIndex('ai_credit_periods_source_ref_key').on(
      table.source,
      table.sourceRef
    ),
  ]
)

export type AiCreditPeriod = typeof aiCreditPeriods.$inferSelect

// One row per AI run: the credits held before it started, then what it really
// cost. Users only ever see credits; the token counts and micro-USD stay here.
export const aiUsage = pgTable(
  'ai_usage',
  {
    id: id(),
    userId: int('user_id').notNull(),
    periodId: int('period_id').notNull(),
    feature: varchar('feature', { length: 32 }).notNull(),
    conversationId: uuid('conversation_id'),
    messageId: varchar('message_id', { length: 64 }),
    title: varchar('title', { length: 200 }),
    status: varchar('status', { length: 16 }).notNull().default('reserved'),
    model: varchar('model', { length: 64 }).notNull(),
    inputTokens: int('input_tokens').notNull().default(0),
    cacheReadTokens: int('cache_read_tokens').notNull().default(0),
    cacheWriteTokens: int('cache_write_tokens').notNull().default(0),
    outputTokens: int('output_tokens').notNull().default(0),
    steps: int('steps').notNull().default(0),
    reservedMicros: int('reserved_micros').notNull(),
    costMicros: int('cost_micros').notNull().default(0),
    createdAt: createdAt(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    index('ai_usage_user_id_created_at_idx').on(table.userId, table.createdAt),
    index('ai_usage_reserved_idx')
      .on(table.userId, table.createdAt)
      .where(sql`${table.status} = 'reserved'`),
  ]
)

export type AiUsage = typeof aiUsage.$inferSelect
