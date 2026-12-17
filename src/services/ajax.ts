import { cache } from 'react'
import toast from 'react-hot-toast'

import { getLanguage } from '@/i18n/language'

import { API_HOST } from '../constants/config'
import type { ApiResponse } from '../contracts/http'
import { createReactQueryClient } from './query-client'

export { createReactQueryClient } from './query-client'

export function resolveApiBase() {
  if (API_HOST && typeof window === 'undefined') {
    return API_HOST
  }

  // Browser: same origin, relative URLs are fine.
  if (typeof window !== 'undefined') {
    return ''
  }

  // Server: the API is this same process, so stay on loopback rather than
  // going back out through the public domain. Node's fetch also rejects the
  // relative URL a browser would happily accept.
  const appOriginPort = process.env.APP_ORIGIN
    ? new URL(process.env.APP_ORIGIN).port
    : ''
  const port = process.env.PORT || appOriginPort || '3000'
  return `http://127.0.0.1:${port}`
}

export async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers)

  // set language if not exist
  if (!headers.has('X-Accept-Language')) {
    headers.set('X-Accept-Language', getLanguage())
  }

  const finalUrl = url.startsWith('http')
    ? url
    : `${resolveApiBase()}/api${url}`

  try {
    const fetchResponse = await fetch(finalUrl, {
      ...options,
      headers,
      credentials: 'include',
      mode: 'cors',
    })
    const response = (await fetchResponse.json()) as ApiResponse<T>
    if (!fetchResponse.ok || response.status >= 400 || !('data' in response)) {
      throw new Error(response.msg)
    }

    return response.data
  } catch (e) {
    if (typeof window !== 'undefined') {
      toast.error('请求挂了... 一会儿再试试')
    }
    return Promise.reject(e)
  }
}

type JsonRequestMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE'
type JsonRequestOptions = Omit<RequestInit, 'body' | 'method'>

export function requestJson<TResponse, TBody>(
  url: string,
  method: JsonRequestMethod,
  payload: TBody,
  options: JsonRequestOptions = {}
): Promise<TResponse> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return request<TResponse>(url, {
    ...options,
    method,
    headers,
    body: JSON.stringify(payload),
  })
}

export const getReactQueryClient = cache(() => createReactQueryClient())
