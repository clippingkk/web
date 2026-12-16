import { z } from 'zod'

/**
 * The chat's tools: what the model may ask for and what each returns
 * (docs/ai-chat.md). Shared by the route, which runs them, and the web's
 * cards, which draw their outputs. iOS mirrors these shapes.
 */

export const chatClippingSchema = z.object({
  id: z.number(),
  content: z.string(),
  pageAt: z.string(),
  createdAt: z.string().nullable(),
  visible: z.boolean(),
  book: z.object({
    title: z.string(),
    doubanId: z.string().nullable(),
    author: z.string().nullable(),
    cover: z.string().nullable(),
  }),
  owner: z.object({
    id: z.number(),
    name: z.string(),
    avatar: z.string(),
    domain: z.string().nullable(),
  }),
  url: z.string(),
})
export type ChatClipping = z.infer<typeof chatClippingSchema>

export const chatBookSchema = z.object({
  doubanId: z.string(),
  title: z.string(),
  author: z.string().nullable(),
  cover: z.string().nullable(),
  rating: z.number().nullable(),
  clippingsCount: z.number(),
  lastReadingAt: z.string().nullable(),
  url: z.string(),
})
export type ChatBook = z.infer<typeof chatBookSchema>

export const chatReaderSchema = z.object({
  id: z.number(),
  name: z.string(),
  avatar: z.string(),
  domain: z.string().nullable(),
  publicCount: z.number(),
  url: z.string(),
})
export type ChatReader = z.infer<typeof chatReaderSchema>

const isoDate = z.iso
  .date()
  .describe('A date as YYYY-MM-DD, in the reader’s time zone')

export const chatToolInputs = {
  search_clippings: z.object({
    query: z
      .string()
      .min(1)
      .max(200)
      .optional()
      .describe(
        'Words to find in the highlight text or the book title. Every term must match; any language works.'
      ),
    doubanId: z
      .string()
      .max(64)
      .optional()
      .describe('Only this book, by the doubanId list_books or get_book gave'),
    bookTitle: z
      .string()
      .max(200)
      .optional()
      .describe('Only books whose title contains this'),
    from: isoDate.optional().describe('Highlights made on or after this day'),
    to: isoDate.optional().describe('Highlights made before this day'),
    scope: z
      .enum(['mine', 'public'])
      .default('mine')
      .describe(
        '"mine" searches the reader’s own highlights; "public" every reader’s public ones'
      ),
    limit: z.number().int().min(1).max(20).default(8),
  }),
  get_clipping: z.object({
    id: z.number().int().positive().describe('The highlight’s id'),
  }),
  list_books: z.object({
    limit: z.number().int().min(1).max(30).default(12),
  }),
  get_book: z.object({
    doubanId: z.string().min(1).max(64),
  }),
  find_readers: z.object({
    doubanId: z
      .string()
      .max(64)
      .optional()
      .describe('Readers with public highlights in this book'),
    clippingId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe('Readers who highlighted the same book as this highlight'),
  }),
  get_reading_stats: z.object({
    year: z
      .number()
      .int()
      .min(2000)
      .max(2100)
      .optional()
      .describe('One year; omit for the whole library by year'),
    granularity: z.enum(['month', 'day']).default('month'),
  }),
  get_yearly_report: z.object({
    year: z.number().int().min(2000).max(2100),
  }),
  make_share_card: z.object({
    clippingId: z.number().int().positive(),
    style: z.enum(['paper', 'ink', 'marker']).default('paper'),
    note: z
      .string()
      .max(140)
      .optional()
      .describe('A line the reader asked to put under the quote'),
  }),
  recommend_books: z.object({
    picks: z
      .array(
        z.object({
          title: z.string().min(1).max(200),
          author: z.string().max(200).optional(),
          reason: z
            .string()
            .min(1)
            .max(400)
            .describe('Why this reader, in one or two sentences'),
          becauseOf: z
            .number()
            .int()
            .positive()
            .optional()
            .describe('The id of a highlight you saw that led to this pick'),
        })
      )
      .min(1)
      .max(5),
  }),
} as const

export type ChatToolName = keyof typeof chatToolInputs
export const CHAT_TOOL_NAMES = Object.keys(chatToolInputs) as ChatToolName[]

export const chatToolOutputs = {
  search_clippings: z.object({
    total: z.number(),
    scope: z.enum(['mine', 'public']),
    query: z.string().nullable(),
    items: z.array(chatClippingSchema),
  }),
  get_clipping: chatClippingSchema,
  list_books: z.object({
    total: z.number(),
    items: z.array(chatBookSchema),
  }),
  get_book: chatBookSchema.extend({
    press: z.string().nullable(),
    pubdate: z.string().nullable(),
    summary: z.string().nullable(),
    tags: z.array(z.string()),
    startReadingAt: z.string().nullable(),
    commentCount: z.number(),
  }),
  find_readers: z.object({ items: z.array(chatReaderSchema) }),
  get_reading_stats: z.object({
    year: z.number().nullable(),
    total: z.number(),
    buckets: z.array(z.object({ label: z.string(), count: z.number() })),
  }),
  get_yearly_report: z.object({
    year: z.number(),
    books: z.number(),
    highlights: z.number(),
    busiestDay: z.object({ date: z.string(), count: z.number() }).nullable(),
    topBooks: z.array(chatBookSchema),
    wrappedUrl: z.string(),
  }),
  make_share_card: z.object({
    clipping: chatClippingSchema,
    style: z.enum(['paper', 'ink', 'marker']),
    note: z.string().nullable(),
    imageUrl: z.string(),
    pageUrl: z.string(),
  }),
  recommend_books: z.object({
    picks: z.array(
      z.object({
        title: z.string(),
        author: z.string().nullable(),
        cover: z.string().nullable(),
        doubanId: z.string().nullable(),
        rating: z.number().nullable(),
        reason: z.string(),
        becauseOf: chatClippingSchema.nullable(),
      })
    ),
  }),
} satisfies Record<ChatToolName, z.ZodType>

export type ChatToolInput<N extends ChatToolName> = z.input<
  (typeof chatToolInputs)[N]
>
export type ChatToolOutput<N extends ChatToolName> = z.infer<
  (typeof chatToolOutputs)[N]
>
export type ShareCardStyle = ChatToolOutput<'make_share_card'>['style']
