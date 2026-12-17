export type GraphQLErrorKind = 'unauthorized' | 'not_found' | 'forbidden'

/** Most actionable first: a missing session outranks anything it hides. */
const PRECEDENCE: readonly GraphQLErrorKind[] = [
  'unauthorized',
  'not_found',
  'forbidden',
]

type ErrorExtensions = Record<string, unknown> | undefined

export function httpStatusOf(extensions: ErrorExtensions) {
  const status = (extensions?.http as { status?: unknown } | undefined)?.status
  return typeof status === 'number' ? status : undefined
}

/**
 * What one GraphQL error means, read from the resolver's `extensions.code` or
 * `extensions.http.status` (src/server/graphql/yoga.ts maskError sets both for
 * an ApiError).
 */
function kindOf(extensions: ErrorExtensions): GraphQLErrorKind | null {
  const code = extensions?.code
  const status = httpStatusOf(extensions)
  if (code === 'UNAUTHORIZED' || status === 401) return 'unauthorized'
  if (code === 'NOT_FOUND' || status === 404) return 'not_found'
  if (code === 'FORBIDDEN' || status === 403) return 'forbidden'
  return null
}

/** The most actionable kind among a response's errors. */
export function kindOfErrors(
  errors: readonly { extensions?: ErrorExtensions }[]
): GraphQLErrorKind | null {
  const kinds = new Set(errors.map((item) => kindOf(item.extensions)))
  return PRECEDENCE.find((kind) => kinds.has(kind)) ?? null
}
