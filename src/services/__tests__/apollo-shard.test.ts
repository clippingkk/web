import { apolloCacheConfig } from '../apollo.shard'

type Merge = (
  existing: { __ref: string }[] | undefined,
  incoming: { __ref: string }[]
) => { __ref: string }[]

it('appends pages without repeating a reference, first occurrence first', () => {
  const book = apolloCacheConfig.typePolicies?.Book?.fields?.clippings as {
    merge: Merge
  }
  const ref = (id: number) => ({ __ref: `Clipping:${id}` })
  expect(book.merge([ref(1), ref(2)], [ref(2), ref(3)])).toEqual([
    ref(1),
    ref(2),
    ref(3),
  ])
  expect(book.merge(undefined, [ref(4), ref(4)])).toEqual([ref(4)])
})
