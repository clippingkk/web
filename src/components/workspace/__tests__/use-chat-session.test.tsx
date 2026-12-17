import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type React from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useChatSession } from '../use-chat-session'

const STORED = '0f8fad5b-d9cb-469f-a165-70867728950e'

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  )
}

function url() {
  return `${window.location.pathname}${window.location.search}`
}

/** The hook as the workspace drives it: the path follows the URL. */
function render(path: string) {
  window.history.replaceState(null, '', path)
  return renderHook(
    ({ pathname }) =>
      useChatSession({ pathname, hasPendingAsk: false, arrivedInPanel: false }),
    { wrapper, initialProps: { pathname: path } }
  )
}

describe('useChatSession', () => {
  beforeEach(() => window.sessionStorage.clear())
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('gives a new chat its own URL once it is asked something', () => {
    const { result } = render('/')
    const { id } = result.current.active
    expect(result.current.active.fresh).toBe(true)

    act(() => result.current.onStarted(id))

    expect(url()).toBe(`/chat/${id}`)
    expect(result.current.active).toEqual({ id, fresh: false })
  })

  it('starts another chat after the first question', () => {
    const { result } = render('/')
    const first = result.current.active.id
    act(() => result.current.onStarted(first))

    act(() => result.current.newChat())

    expect(result.current.active.id).not.toBe(first)
    expect(result.current.active.fresh).toBe(true)
    expect(url()).toBe('/')
  })

  it('keeps an untouched new chat when New chat is pressed again', () => {
    const { result } = render('/')
    const { id } = result.current.active
    act(() => result.current.newChat())
    expect(result.current.active.id).toBe(id)
  })

  it('opens the conversation a chat URL names', () => {
    const { result } = render(`/chat/${STORED}`)
    expect(result.current.active).toEqual({ id: STORED, fresh: false })

    act(() => result.current.newChat())
    expect(result.current.active.id).not.toBe(STORED)
    expect(url()).toBe('/')
  })

  it('follows the URL when it moves on its own', () => {
    const { result, rerender } = render('/')
    const fresh = result.current.active.id

    rerender({ pathname: `/chat/${STORED}` })
    expect(result.current.active).toEqual({ id: STORED, fresh: false })

    rerender({ pathname: '/' })
    expect(result.current.active.fresh).toBe(true)
    expect(result.current.active.id).not.toBe(STORED)
    expect(result.current.active.id).not.toBe(fresh)
  })

  it('sends a chat URL without a conversation id to a new chat', () => {
    const { result } = render('/chat/nope')
    expect(result.current.active.fresh).toBe(true)
    expect(url()).toBe('/')
  })

  it('pushes a conversation picked from the menu', () => {
    const { result } = render('/')
    act(() => result.current.select(STORED))
    expect(url()).toBe(`/chat/${STORED}`)
    expect(result.current.active).toEqual({ id: STORED, fresh: false })
  })

  it('leaves the URL to a page open in the panel', () => {
    const { result } = render('/dash/leo/home')
    act(() => result.current.select(STORED))
    expect(url()).toBe('/dash/leo/home')
    expect(window.sessionStorage.getItem('ck:chat')).toBe(STORED)
  })
})
