import DataLoader from 'dataloader'
import { and, inArray, isNull } from 'drizzle-orm'

import { getDatabase } from '../db'
import { users, type User } from '../db/schema'

/**
 * Per-operation batching for field resolvers. A list of 20 highlights asks
 * for 20 creators; without this each one is its own query. Keyed by the
 * GraphQL context, which yoga creates once per operation, so nothing is
 * shared between readers or requests.
 */
type Loaders = { user: DataLoader<number, User | null> }

const byContext = new WeakMap<object, Loaders>()

function createLoaders(): Loaders {
  return {
    user: new DataLoader(
      async (ids) => {
        const rows = await getDatabase()
          .db.select()
          .from(users)
          .where(and(inArray(users.id, [...ids]), isNull(users.deletedAt)))
        const found = new Map(rows.map((row) => [row.id, row]))
        return ids.map((id) => found.get(id) ?? null)
      },
      { maxBatchSize: 500 }
    ),
  }
}

export function loaders(context: object): Loaders {
  let current = byContext.get(context)
  if (!current) {
    current = createLoaders()
    byContext.set(context, current)
  }
  return current
}
