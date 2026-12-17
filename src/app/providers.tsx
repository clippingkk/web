'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import type React from 'react'
import { useState, useEffect } from 'react'

import ThemeSync from '@/components/theme/theme-sync'

import { createReactQueryClient } from '../services/query-client'
import profile from '../utils/profile'

type ClientOnlyProvidersProps = {
  children: React.ReactNode
}

function ClientOnlyProviders(props: ClientOnlyProvidersProps) {
  const { children } = props
  // Use useState to ensure QueryClient is created only once per client instance
  const [rq] = useState(() => createReactQueryClient())
  useEffect(() => {
    profile.onLogout()
  }, [])
  return (
    <QueryClientProvider client={rq}>
      <ThemeSync />
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}

export default ClientOnlyProviders
