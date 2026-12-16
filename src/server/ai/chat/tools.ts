import { tool } from 'ai'

import {
  chatToolInputs,
  type ChatToolName,
  type ChatToolOutput,
} from '@/lib/ai/chat-tools'
import { wenquRequest, type WenquSearchResponse } from '@/services/wenqu'

import { readingStats, yearlyReport } from '../../mcp/queries'
import {
  bookDetail,
  presentBooks,
  readersOf,
  searchLibrary,
  shelf,
  visibleClipping,
  type LibraryContext,
} from './library'

/**
 * The chat's tools (docs/ai-chat.md). A tool that cannot answer throws, and
 * its message reaches the model as the tool's error, so it can say so.
 */

const WENQU_TIMEOUT_MS = 4_000

export class ToolError extends Error {}

const descriptions: Record<ChatToolName, string> = {
  search_clippings:
    'Find highlights. Searches the reader’s own highlights by default; scope "public" searches every reader’s public highlights. With no filters it lists the latest. The app shows the results as cards, so quote them only as they come back.',
  get_clipping:
    'One highlight by id: the reader’s own or any public one. Use it for a highlight the reader attached or one a search returned.',
  list_books:
    'The books on the reader’s shelf, most recently read first, with how many highlights each has.',
  get_book:
    'One book by doubanId: its details, the reader’s highlights count and dates, and how many comments its discussion has.',
  find_readers:
    'Other readers with public highlights in a book, by doubanId or by one of the book’s highlights.',
  get_reading_stats:
    'How many highlights the reader made over time: by month or day within a year, or by year across the library when no year is given.',
  get_yearly_report:
    'A summary of one year of reading: books, highlights, the busiest day and the top books, with a link to the year’s Wrapped story.',
  make_share_card:
    'Make a shareable image of one highlight. Call it when the reader asks to share or post a highlight.',
  recommend_books:
    'Show book recommendations as cards. Call it once with every pick instead of listing books in prose, after reading the reader’s highlights.',
}

export function chatTools(context: LibraryContext) {
  const clipping = async (id: number) => {
    const found = await visibleClipping(context, id)
    if (!found)
      throw new ToolError(`No highlight ${id} that this reader can see.`)
    return found
  }

  return {
    search_clippings: tool({
      description: descriptions.search_clippings,
      inputSchema: chatToolInputs.search_clippings,
      execute: (input): Promise<ChatToolOutput<'search_clippings'>> =>
        searchLibrary(context, input),
    }),
    get_clipping: tool({
      description: descriptions.get_clipping,
      inputSchema: chatToolInputs.get_clipping,
      execute: ({ id }): Promise<ChatToolOutput<'get_clipping'>> =>
        clipping(id),
    }),
    list_books: tool({
      description: descriptions.list_books,
      inputSchema: chatToolInputs.list_books,
      execute: ({ limit }): Promise<ChatToolOutput<'list_books'>> =>
        shelf(context, limit),
    }),
    get_book: tool({
      description: descriptions.get_book,
      inputSchema: chatToolInputs.get_book,
      execute: async ({ doubanId }): Promise<ChatToolOutput<'get_book'>> => {
        const book = await bookDetail(context, doubanId)
        if (!book) throw new ToolError(`No book with doubanId ${doubanId}.`)
        return book
      },
    }),
    find_readers: tool({
      description: descriptions.find_readers,
      inputSchema: chatToolInputs.find_readers,
      execute: async ({
        doubanId,
        clippingId,
      }): Promise<ChatToolOutput<'find_readers'>> => {
        const bookId =
          doubanId ??
          (clippingId ? (await clipping(clippingId)).book.doubanId : null)
        if (!bookId)
          throw new ToolError(
            'Give a doubanId, or a highlight that belongs to a known book.'
          )
        return { items: await readersOf(context, bookId) }
      },
    }),
    get_reading_stats: tool({
      description: descriptions.get_reading_stats,
      inputSchema: chatToolInputs.get_reading_stats,
      execute: async ({
        year,
        granularity,
      }): Promise<ChatToolOutput<'get_reading_stats'>> => {
        const range = year
          ? {
              from: new Date(Date.UTC(year, 0, 1)),
              to: new Date(Date.UTC(year + 1, 0, 1)),
            }
          : {}
        const { buckets } = await readingStats(
          context.userId,
          year ? granularity : 'year',
          range
        )
        return {
          year: year ?? null,
          total: buckets.reduce((sum, bucket) => sum + bucket.count, 0),
          buckets: buckets.map((bucket) => ({
            label: bucket.period,
            count: bucket.count,
          })),
        }
      },
    }),
    get_yearly_report: tool({
      description: descriptions.get_yearly_report,
      inputSchema: chatToolInputs.get_yearly_report,
      execute: async ({
        year,
      }): Promise<ChatToolOutput<'get_yearly_report'>> => {
        const report = await yearlyReport(context.userId, year)
        const matched = report.books.filter(
          (book) => book.doubanId !== '' && book.doubanId !== '0'
        )
        return {
          year,
          books: matched.length,
          highlights: report.books.reduce(
            (sum, book) => sum + book.clippingsCount,
            0
          ),
          busiestDay: report.busiestDay
            ? {
                date: report.busiestDay.period,
                count: report.busiestDay.count,
              }
            : null,
          topBooks: await presentBooks(context, matched.slice(0, 5)),
          wrappedUrl: context.url(`/report/wrapped/${year}`),
        }
      },
    }),
    make_share_card: tool({
      description: descriptions.make_share_card,
      inputSchema: chatToolInputs.make_share_card,
      execute: async ({
        clippingId,
        style,
        note,
      }): Promise<ChatToolOutput<'make_share_card'>> => {
        const found = await clipping(clippingId)
        const params = new URLSearchParams({ style })
        if (note) params.set('note', note)
        return {
          clipping: found,
          style,
          note: note ?? null,
          imageUrl: context.url(`/api/v3/share-card/${found.id}?${params}`),
          pageUrl: found.url,
        }
      },
    }),
    recommend_books: tool({
      description: descriptions.recommend_books,
      inputSchema: chatToolInputs.recommend_books,
      execute: async ({
        picks,
      }): Promise<ChatToolOutput<'recommend_books'>> => ({
        picks: await Promise.all(
          picks.map(async (pick) => {
            const [book, because] = await Promise.all([
              findBook(pick.title, pick.author),
              pick.becauseOf
                ? visibleClipping(context, pick.becauseOf)
                : Promise.resolve(null),
            ])
            return {
              title: book?.title || pick.title,
              author: book?.author || pick.author || null,
              cover: book?.image || null,
              doubanId: book ? String(book.doubanId) : null,
              rating: book?.rating || null,
              reason: pick.reason,
              becauseOf: because,
            }
          })
        ),
      }),
    }),
  }
}

export type ChatTools = ReturnType<typeof chatTools>

const normalize = (value: string) =>
  value.toLowerCase().replaceAll(/[\s\p{P}]/gu, '')

/** The Wenqu book a recommendation names, when its title matches. */
async function findBook(title: string, author?: string) {
  const response = await wenquRequest<WenquSearchResponse>(
    `/books/search?query=${encodeURIComponent(title)}&limit=5&offset=0`,
    { signal: AbortSignal.timeout(WENQU_TIMEOUT_MS) }
  ).catch(() => null)
  const wanted = normalize(title)
  const candidates = (response?.books ?? []).filter((book) => {
    const found = normalize(book.title)
    return found.includes(wanted) || wanted.includes(found)
  })
  const byAuthor = author
    ? candidates.find((book) =>
        normalize(book.author).includes(normalize(author))
      )
    : undefined
  return byAuthor ?? candidates[0] ?? null
}
