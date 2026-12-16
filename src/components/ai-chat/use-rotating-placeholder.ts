'use client'

import { useEffect, useState } from 'react'

import { useTranslation } from '@/i18n/client'

const KEYS = ['passage', 'solitude', 'readers', 'share'] as const
const EVERY_MS = 3200

/** The composer's placeholder, cycling through example questions while it is empty. */
export function useRotatingPlaceholder(active: boolean) {
  const { t } = useTranslation(undefined, 'chat')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % KEYS.length)
    }, EVERY_MS)
    return () => window.clearInterval(timer)
  }, [active])

  return t(`composer.placeholders.${KEYS[index]}`)
}
