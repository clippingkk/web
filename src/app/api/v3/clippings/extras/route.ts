import { noStore } from '@/app/api/auth/native/shared'
import { optionalUserId } from '@/server/auth'
import { clippingExtras, parseClippingIds } from '@/server/clippings/extras'
import { options, route } from '@/server/http'

/**
 * `GET /api/v3/clippings/extras?ids=1,2,3`: source, the owner's Kindle note,
 * comment and reaction counts for highlight cards. Ids the caller may not see
 * are left out.
 */
export const GET = route(async (request) => {
  const userId = (await optionalUserId(request)) ?? 0
  const ids = parseClippingIds(new URL(request.url).searchParams.get('ids'))
  return noStore({ items: await clippingExtras(ids, userId) })
}, 'clippings.extras')

export const OPTIONS = options
