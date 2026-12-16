import { GraphQLError } from 'graphql'
import type { YogaInitialContext } from 'graphql-yoga'

import { optionalUserId } from '../auth'
import { ApiError } from '../errors'

export type GraphQLContext = {
  request: Request
  userId: number
  ip: string
  language: string
}

export async function createGraphQLContext(
  initial: YogaInitialContext
): Promise<GraphQLContext> {
  const request = initial.request
  const language =
    request.headers.get('x-accept-language') ??
    request.headers.get('accept-language') ??
    'en'
  try {
    return {
      request,
      userId: await optionalUserId(request),
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '',
      language: language.split(',')[0],
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw new GraphQLError(error.message, {
        originalError: error,
        extensions: {
          code: error.code,
          http: { status: error.status },
        },
      })
    }
    // A plain Error (e.g. a transient Redis or DB connection failure) must also
    // become a GraphQLError so graphql-yoga can return a proper HTTP response
    // rather than letting the exception escape yoga.fetch() and reach the outer
    // route() catch block as an unhandled 500.
    throw new GraphQLError('Service temporarily unavailable', {
      originalError: error instanceof Error ? error : new Error(String(error)),
      extensions: {
        code: 'SERVICE_UNAVAILABLE',
        http: { status: 503 },
      },
    })
  }
}
