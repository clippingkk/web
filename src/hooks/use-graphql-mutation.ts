'use client'

import type { TypedDocumentNode } from '@graphql-typed-document-node/core'
import { useMutation } from '@tanstack/react-query'

import { graphqlRequest } from '@/services/graphql-client'

/**
 * A React Query mutation that runs one GraphQL document. `mutateAsync`
 * resolves with the operation's data and rejects with a GraphQLRequestError.
 */
export function useGraphQLMutation<TData, TVariables>(
  document: TypedDocumentNode<TData, TVariables>,
  options: { quiet?: boolean } = {}
) {
  const { quiet } = options
  return useMutation({
    mutationFn: (variables: TVariables) =>
      graphqlRequest(document, variables, { quiet }),
  })
}
