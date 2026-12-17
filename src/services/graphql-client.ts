import type { TypedDocumentNode } from '@graphql-typed-document-node/core'
import type { DocumentNode } from 'graphql'
import { print } from 'graphql/language/printer'
import { toast } from 'react-hot-toast'

import { getLanguage } from '@/i18n/language'
import profile from '@/utils/profile'

import {
  type GraphQLErrorKind,
  httpStatusOf,
  kindOfErrors,
} from './graphql-error-kind'

export type GraphQLErrorItem = {
  message: string
  path?: readonly (string | number)[]
  extensions?: Record<string, unknown>
}

/**
 * A failed operation: the resolver errors the server sent, or none when the
 * request itself failed (`status` is then the HTTP status, 0 for no response).
 */
export class GraphQLRequestError extends Error {
  readonly errors: readonly GraphQLErrorItem[]
  readonly status: number

  constructor(status: number, errors: readonly GraphQLErrorItem[] = []) {
    super(
      errors[0]?.message || `GraphQL request failed (${status || 'network'})`
    )
    this.name = 'GraphQLRequestError'
    this.status = status
    this.errors = errors
  }
}

export function graphqlErrorKind(error: unknown): GraphQLErrorKind | null {
  if (!(error instanceof GraphQLRequestError)) return null
  if (error.errors.length === 0)
    return error.status === 401 ? 'unauthorized' : null
  return kindOfErrors(error.errors)
}

/** Whether the server refused the operation with a 429 (too many requests). */
export function isRateLimited(error: unknown) {
  if (!(error instanceof GraphQLRequestError)) return false
  return (
    error.status === 429 ||
    error.errors.some((item) => httpStatusOf(item.extensions) === 429)
  )
}

const sources = new WeakMap<DocumentNode, string>()

/** Generated documents are module constants, so each is printed once. */
function sourceOf(document: DocumentNode) {
  let source = sources.get(document)
  if (!source) {
    source = print(document)
    sources.set(document, source)
  }
  return source
}

function operationNameOf(document: DocumentNode) {
  for (const definition of document.definitions)
    if (definition.kind === 'OperationDefinition') return definition.name?.value
  return undefined
}

type GraphQLResponse<TData> = {
  data?: TData | null
  errors?: GraphQLErrorItem[]
}

type RequestOptions = {
  signal?: AbortSignal
  /** Skip the error toast, for callers that explain the failure themselves. */
  quiet?: boolean
}

async function send<TData>(
  document: DocumentNode,
  variables: unknown,
  signal: AbortSignal | undefined
): Promise<TData> {
  let response: Response
  try {
    response = await fetch('/api/v2/graphql', {
      method: 'POST',
      credentials: 'same-origin',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/graphql-response+json, application/json',
        'X-Accept-Language': getLanguage(),
      },
      body: JSON.stringify({
        query: sourceOf(document),
        variables: variables ?? {},
        operationName: operationNameOf(document),
      }),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new GraphQLRequestError(0)
  }
  let body: GraphQLResponse<TData> | undefined
  try {
    body = (await response.json()) as GraphQLResponse<TData>
  } catch {
    body = undefined
  }
  if (body?.errors?.length)
    throw new GraphQLRequestError(response.status, body.errors)
  if (!response.ok || !body?.data)
    throw new GraphQLRequestError(response.status)
  return body.data
}

/**
 * Runs one GraphQL operation from the browser against this app's own
 * `/api/v2/graphql`, with the reader's session cookie. Throws a
 * `GraphQLRequestError` for resolver errors (partial data is dropped, as
 * Apollo's default error policy did) and for failed requests.
 *
 * A resolver error is shown as a toast unless `quiet` is set; an expired
 * session clears what is left of the old client-side login state.
 */
export async function graphqlRequest<TData, TVariables>(
  document: TypedDocumentNode<TData, TVariables>,
  variables?: TVariables,
  options: RequestOptions = {}
): Promise<TData> {
  try {
    return await send<TData>(document, variables, options.signal)
  } catch (error) {
    if (graphqlErrorKind(error) === 'unauthorized') profile.onLogout()
    else if (
      !options.quiet &&
      error instanceof GraphQLRequestError &&
      error.errors.length > 0
    )
      toast.error(error.message)
    throw error
  }
}
