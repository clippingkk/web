import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import MenuBooks from '../menu-books'

type WenquAnswer = {
  count: number
  books: { doubanId: number; title: string; image: string }[]
}

const mocks = vi.hoisted(() => ({
  shelf: [] as { doubanId: string; clippingsCount: number }[],
  wenqu: vi.fn<() => Promise<WenquAnswer>>(),
}))

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

vi.mock('@/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock('@/services/graphql-client', () => ({
  graphqlRequest: async () => ({
    books: mocks.shelf.map((b) => ({ ...b, lastReadingAt: null })),
  }),
}))

vi.mock('@/services/wenqu', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/wenqu')>()
  return {
    ...actual,
    wenquBooksByIdsQueryOptions: (dbIds: string[]) => ({
      queryKey: ['wenqu', 'books', 'dbIds', dbIds] as const,
      queryFn: mocks.wenqu,
    }),
  }
})

function renderMenu() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MenuBooks uid={1} slug="reader" />
    </QueryClientProvider>
  )
}

const skeletons = () => screen.queryAllByTestId('menu-book-title-skeleton')

describe('MenuBooks', () => {
  beforeEach(() => {
    mocks.shelf = [
      { doubanId: '35196328', clippingsCount: 49 },
      { doubanId: '36104107', clippingsCount: 22 },
    ]
    mocks.wenqu.mockReset()
  })

  it('shows a loading row, not "Untitled", while Wenqu is answering', async () => {
    let answer: (value: WenquAnswer) => void = () => {}
    mocks.wenqu.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )
    renderMenu()

    await waitFor(() => expect(skeletons()).toHaveLength(2))
    expect(screen.queryByText('workspace.bookUntitled')).toBeNull()
    expect(screen.getAllByText('workspace.bookLoading')).toHaveLength(2)
    expect(screen.getByText('49')).toBeTruthy()

    answer({
      count: 2,
      books: [
        { doubanId: 35196328, title: '伊甸之东', image: '/a.jpg' },
        { doubanId: 36104107, title: '经略幽燕', image: '/b.jpg' },
      ],
    })

    await waitFor(() => expect(screen.getByText('伊甸之东')).toBeTruthy())
    expect(screen.getByText('经略幽燕')).toBeTruthy()
    expect(skeletons()).toHaveLength(0)
  })

  it('calls a book untitled only once Wenqu has no title for it', async () => {
    mocks.wenqu.mockResolvedValue({
      count: 1,
      books: [{ doubanId: 35196328, title: '伊甸之东', image: '/a.jpg' }],
    })
    renderMenu()

    await waitFor(() => expect(screen.getByText('伊甸之东')).toBeTruthy())
    expect(screen.getAllByText('workspace.bookUntitled')).toHaveLength(1)
    expect(skeletons()).toHaveLength(0)
  })

  it('falls back to "Untitled" when Wenqu fails', async () => {
    mocks.wenqu.mockRejectedValue(new Error('wenqu down'))
    renderMenu()

    await waitFor(() =>
      expect(screen.getAllByText('workspace.bookUntitled')).toHaveLength(2)
    )
    expect(skeletons()).toHaveLength(0)
  })
})
