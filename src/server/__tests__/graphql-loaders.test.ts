// @vitest-environment node

import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const getDatabaseMock = vi.hoisted(() => vi.fn())
vi.mock('../db', () => ({ getDatabase: getDatabaseMock }))

import { migratePglite } from '../db/__tests__/pglite'
import * as schema from '../db/schema'
import type { Clipping, Comment } from '../db/schema'
import type { GraphQLContext } from '../graphql/context'
import { resolvers } from '../graphql/resolvers'

const pg = new PGlite()
const queries: string[] = []
const db = drizzle(pg, {
  schema,
  logger: { logQuery: (query) => void queries.push(query) },
})

const context = () => ({ userId: 0 }) as GraphQLContext

beforeAll(async () => {
  await migratePglite(pg)
  getDatabaseMock.mockReturnValue({ db })
  await db.insert(schema.users).values(
    [1, 2, 3].map((id) => ({
      id,
      name: `user-${id}`,
      email: `user-${id}@example.com`,
      pwd: '',
      checked: true,
      deletedAt: id === 3 ? new Date() : null,
    }))
  )
}, 30000)
afterAll(() => pg.close())

/** Twenty highlights by two readers, as a feed page would list them. */
const feed = Array.from(
  { length: 20 },
  (_, i) => ({ id: i + 1, createdBy: (i % 2) + 1 }) as Clipping
)

describe('creator fields', () => {
  it('load a page of creators in one query', async () => {
    const ctx = context()
    queries.length = 0
    const creators = await Promise.all(
      feed.map((clipping) => resolvers.Clipping.creator(clipping, {}, ctx))
    )
    expect(creators.map((user) => user.name)).toEqual(
      feed.map((clipping) => `user-${clipping.createdBy}`)
    )
    expect(queries).toHaveLength(1)
  })

  it('share the batch across types in one operation', async () => {
    const ctx = context()
    queries.length = 0
    await Promise.all([
      resolvers.Clipping.creator({ createdBy: 1 } as Clipping, {}, ctx),
      resolvers.Comment.creator({ createdBy: 2 } as Comment, {}, ctx),
      resolvers.Reaction.creator({ creator: 1 } as never, {}, ctx),
    ])
    expect(queries).toHaveLength(1)
  })

  it('never share a cache between operations', async () => {
    await resolvers.Clipping.creator(
      { createdBy: 1 } as Clipping,
      {},
      context()
    )
    queries.length = 0
    await resolvers.Clipping.creator(
      { createdBy: 1 } as Clipping,
      {},
      context()
    )
    expect(queries).toHaveLength(1)
  })

  it('still treat a deleted or missing user as not found', async () => {
    const ctx = context()
    await expect(
      resolvers.Clipping.creator({ createdBy: 3 } as Clipping, {}, ctx)
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      resolvers.Clipping.creator({ createdBy: 99 } as Clipping, {}, ctx)
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
