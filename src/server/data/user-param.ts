/** How a `/dash/[userid]` segment names a user; no request scope needed. */

export type UserParam = { id: number } | { domain: string }

const MAX_INT = 2 ** 31 - 1

export function decode(param: string) {
  try {
    return decodeURIComponent(param)
  } catch {
    return param
  }
}

/**
 * How a `[userid]` segment identifies a user: all digits is an id (as long as
 * it fits GraphQL's Int and is positive -- `me(id: 0)` would mean "whoever is
 * signed in"), anything else a domain, compared lowercase.
 */
export function parseUserParam(param: string): UserParam {
  if (/^\d+$/.test(param)) {
    const id = Number(param)
    if (id > 0 && id <= MAX_INT) return { id }
  }
  return { domain: decode(param).toLowerCase() }
}
