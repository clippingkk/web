import { CombinedGraphQLErrors, ServerError } from '@apollo/client'

import { type GraphQLErrorKind, kindOfErrors } from './graphql-error-kind'

export type ApolloErrorKind = GraphQLErrorKind

/**
 * What a failed Apollo operation means for the page (server components only;
 * the browser uses `graphqlErrorKind` from graphql-client.ts).
 *
 * A transport-level 404 is deliberately not "not found": it means the GraphQL
 * endpoint itself was misrouted, and rendering a not-found page for it would
 * hide a broken deployment. A transport-level 401 is still a lost session.
 */
export function classifyApolloError(error: unknown): ApolloErrorKind | null {
  if (ServerError.is(error))
    return error.statusCode === 401 ? 'unauthorized' : null
  if (!CombinedGraphQLErrors.is(error)) return null
  return kindOfErrors(error.errors)
}
