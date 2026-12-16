// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.DATABASE_URL ??= 'postgresql://postgres:admin@localhost:5432/test'
  process.env.REDIS_URL ??= 'redis://localhost:6379'
})
const state = vi.hoisted(() => ({
  userId: 0,
  chat: undefined as unknown,
  title: undefined as unknown,
}))
vi.mock('../db', () => ({ getDatabase: vi.fn() }))
vi.mock('../billing/premium', () => ({ premiumEndAt: async () => null }))
vi.mock('../redis', () => ({
  rateLimit: async () => ({ allowed: true, count: 1 }),
}))
vi.mock('../auth', () => ({ requireUserId: async () => state.userId }))
vi.mock('../mcp/books', () => ({ booksByDoubanIds: async () => new Map() }))
vi.mock('../ai/chat/models', () => ({
  chatModel: () => ({ id: 'claude-sonnet-5-5', model: state.chat }),
  titleModel: () => ({ id: 'claude-haiku-5-5', model: state.title }),
}))

import { handleChat } from '../ai/chat/run'
import { MICROS_PER_CREDIT } from '../ai/pricing'
import { getDatabase } from '../db'
import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'

const pg = new PGlite()
const db = drizzle(pg, { schema })
const CONVERSATION = '6f1c2e9a-8f7b-4c1d-9a2e-3b4c5d6e7f80'

const usage = (input: number, output: number) => ({
  inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: output, text: output, reasoning: 0 },
})
const finish = (
  unified: 'stop' | 'tool-calls',
  input: number,
  output: number
) => ({
  type: 'finish' as const,
  finishReason: { unified, raw: unified },
  usage: usage(input, output),
})

beforeAll(async () => {
  await migratePglite(pg)
  vi.mocked(getDatabase).mockReturnValue({ db } as never)
}, 30000)
beforeEach(async () => {
  await pg.exec(
    'TRUNCATE users, clippings, ai_credit_periods, ai_usage, ai_conversations RESTART IDENTITY CASCADE'
  )
  ;[{ id: state.userId }] = await db
    .insert(schema.users)
    .values({
      name: 'Reader',
      email: 'reader@example.com',
      pwd: '',
      checked: true,
      domain: 'reader',
    })
    .returning()
  await db.insert(schema.clippings).values({
    title: 'Letters to a Young Poet',
    content: 'Love your solitude and bear the pain it causes you.',
    bookId: '0',
    dataId: 'k1',
    createdBy: state.userId,
  })
  state.chat = new MockLanguageModelV4({
    doStream: [
      {
        stream: convertArrayToReadableStream([
          { type: 'stream-start', warnings: [] },
          {
            type: 'tool-call',
            toolCallId: 'call_1',
            toolName: 'search_clippings',
            input: JSON.stringify({ query: 'solitude' }),
          },
          finish('tool-calls', 30_000, 200),
        ]),
      },
      {
        stream: convertArrayToReadableStream([
          { type: 'stream-start', warnings: [] },
          { type: 'text-start', id: 't1' },
          { type: 'text-delta', id: 't1', delta: 'Rilke asks you to ' },
          { type: 'text-delta', id: 't1', delta: 'keep it.' },
          { type: 'text-end', id: 't1' },
          finish('stop', 31_000, 100),
        ]),
      },
    ],
  })
  state.title = new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text: '“Solitude in Rilke”' }],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: usage(200, 10),
      warnings: [],
    },
  })
})
afterAll(() => pg.close())

function ask(text: string, id = 'msg_1') {
  return new Request('http://localhost/api/v3/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: CONVERSATION,
      trigger: 'submit-message',
      message: { id, role: 'user', parts: [{ type: 'text', text }] },
      model: 'auto',
      timeZone: 'Asia/Shanghai',
    }),
  })
}

async function chunks(response: Response) {
  const text = await response.text()
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]')
    .map((line) => JSON.parse(line.slice(6)) as Record<string, unknown>)
}

async function stored() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const rows = await db
      .select()
      .from(schema.aiMessages)
      .orderBy(schema.aiMessages.seq)
    if (rows.length >= 2) return rows
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return db.select().from(schema.aiMessages).orderBy(schema.aiMessages.seq)
}

it('answers with tool cards, charges the run and stores both messages', async () => {
  const response = await handleChat(ask('What did I keep about solitude?'))
  expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
  const events = await chunks(response)

  const output = events.find((event) => event.type === 'tool-output-available')
  expect(output).toMatchObject({
    toolCallId: 'call_1',
    output: {
      scope: 'mine',
      total: 1,
      items: [
        {
          content: 'Love your solitude and bear the pain it causes you.',
          book: { title: 'Letters to a Young Poet', doubanId: null },
          owner: { name: 'Reader', domain: 'reader' },
          url: expect.stringMatching(/\/dash\/reader\/clippings\/\d+$/),
        },
      ],
    },
  })
  const text = events
    .filter((event) => event.type === 'text-delta')
    .map((event) => event.delta)
    .join('')
  expect(text).toBe('Rilke asks you to keep it.')
  expect(events.find((event) => event.type === 'data-title')).toMatchObject({
    data: { title: 'Solitude in Rilke' },
    transient: true,
  })
  const done = events.at(-1)
  // 61k input at $2/M and 300 output at $10/M: 125 000 µ$, 12.5 credits.
  expect(done).toMatchObject({
    type: 'finish',
    messageMetadata: { credits: 13, remaining: 17 },
  })

  const rows = await stored()
  expect(rows.map((row) => row.role)).toEqual(['user', 'assistant'])
  const [conversation] = await db.select().from(schema.aiConversations)
  expect(conversation).toMatchObject({
    userId: state.userId,
    title: 'Solitude in Rilke',
    messageCount: 2,
  })
  const usageRows = await db.select().from(schema.aiUsage)
  expect(usageRows.map((row) => [row.feature, row.status])).toEqual(
    expect.arrayContaining([
      ['chat', 'settled'],
      ['title', 'settled'],
    ])
  )
})

it('refuses with 402 and stores nothing when the credits are spent', async () => {
  await db.insert(schema.aiCreditPeriods).values({
    userId: state.userId,
    plan: 'free',
    source: 'monthly',
    periodStart: new Date(Date.now() - 1000),
    periodEnd: new Date(Date.now() + 86_400_000),
    grantedMicros: 30 * MICROS_PER_CREDIT,
    usedMicros: 30 * MICROS_PER_CREDIT,
  })
  await expect(handleChat(ask('Anything?'))).rejects.toMatchObject({
    status: 402,
    code: 'CREDITS_EXHAUSTED',
  })
  expect(await db.select().from(schema.aiMessages)).toHaveLength(0)
})

it('answers 404 for another reader’s conversation', async () => {
  await db.insert(schema.aiConversations).values({
    id: CONVERSATION,
    userId: state.userId + 100,
  })
  await expect(handleChat(ask('Hello'))).rejects.toMatchObject({
    status: 404,
  })
})

it('drops refs to highlights the reader cannot see', async () => {
  const [hidden] = await db
    .insert(schema.clippings)
    .values({
      title: 'Private',
      content: 'Not yours',
      dataId: 'k2',
      createdBy: state.userId + 100,
      visible: false,
    })
    .returning()
  const request = new Request('http://localhost/api/v3/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: CONVERSATION,
      trigger: 'submit-message',
      message: {
        id: 'msg_ref',
        role: 'user',
        parts: [
          { type: 'text', text: 'Tell me about this' },
          { type: 'data-ref', data: { kind: 'clipping', id: hidden.id } },
        ],
      },
    }),
  })
  await chunks(await handleChat(request))
  const [question] = await db
    .select()
    .from(schema.aiMessages)
    .where(eq(schema.aiMessages.id, 'msg_ref'))
  expect(question.parts).toEqual([{ type: 'text', text: 'Tell me about this' }])
})
