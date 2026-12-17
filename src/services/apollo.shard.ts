import type { InMemoryCacheConfig } from '@apollo/client'
import { loadDevMessages, loadErrorMessages } from '@apollo/client/dev'

if (process.env.NODE_ENV !== 'production') {
  // Adds messages only in a dev environment
  loadDevMessages()
  loadErrorMessages()
}

export const apolloCacheConfig: InMemoryCacheConfig = {
  typePolicies: {
    Query: {
      fields: {
        books: {
          keyArgs: ['doubanId'],
          merge: simpleDistArrayMerge,
        },
      },
    },
    Book: {
      keyFields: ['doubanId'],
      fields: {
        clippings: {
          merge: simpleDistArrayMerge,
        },
      },
    },
    ClippingListResponse: {
      fields: {
        items: {
          merge: simpleDistArrayMerge,
        },
      },
    },
    User: {
      fields: {
        recents: {
          merge: simpleDistArrayMerge,
        },
      },
    },
  },
}

function simpleDistArrayMerge(
  existings: { __ref: string }[] = [],
  incoming: { __ref: string }[] = []
) {
  // The first occurrence of each ref wins, as lodash's uniqBy kept it.
  const byRef = new Map<string, { __ref: string }>()
  for (const item of [...existings, ...incoming]) {
    // oxlint-disable-next-line no-underscore-dangle -- Apollo's reference key
    const ref = item.__ref
    if (!byRef.has(ref)) byRef.set(ref, item)
  }
  return [...byRef.values()]
}
