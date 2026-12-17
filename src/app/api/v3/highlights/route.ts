import { noStore } from '@/app/api/auth/native/shared'
import { HIGHLIGHTS_PAGE_SIZE, parseHighlightFilters } from '@/lib/highlights'
import { optionalUserId } from '@/server/auth'
import { ApiError } from '@/server/errors'
import { listHighlights } from '@/server/highlights/list'
import { options, route } from '@/server/http'

function integer(value: string | null, fallback: number) {
  if (value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0)
    throw new ApiError('invalid number')
  return parsed
}

/**
 * One page of a reader's highlights for the Highlights page:
 * `?uid=&offset=&limit=` plus the page's filters (`q`, `book`, `vis`, `notes`,
 * `sort`). Signed out works too, for public highlights.
 */
export const GET = route(async (request) => {
  const viewerId = await optionalUserId(request)
  const params = new URL(request.url).searchParams
  const ownerId = integer(params.get('uid'), 0)
  if (!ownerId) throw new ApiError('uid is required')
  return noStore(
    await listHighlights({
      ownerId,
      viewerId,
      filters: parseHighlightFilters(params),
      limit: integer(params.get('limit'), HIGHLIGHTS_PAGE_SIZE),
      offset: integer(params.get('offset'), 0),
    })
  )
}, 'highlights.list')

export const OPTIONS = options
