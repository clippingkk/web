'use client'

import { useEffect, useState } from 'react'

/** Characters added per step, and the step, of an AI answer being written out. */
export const WRITE_STEP = 3
export const WRITE_INTERVAL_MS = 24

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * How much of `text` to show while it is written out in front of the reader,
 * a few characters at a time, starting once `start` is true. A new `text`
 * starts over. With reduced motion the whole text shows at once.
 *
 * The ticks are plain state updates, never Transitions, so they don't start
 * a view transition each.
 */
export function useWrittenText(text: string, start = true) {
  const [written, setWritten] = useState({ text, shown: 0 })
  // A new text starts over, in the same render rather than a frame late.
  if (written.text !== text) setWritten({ text, shown: 0 })
  const shown = written.text === text ? written.shown : 0

  // Asked during render: the server has no preference and never starts.
  const instant = start && prefersReducedMotion()

  useEffect(() => {
    if (!start || instant) return
    const timer = window.setInterval(() => {
      setWritten((current) => {
        if (current.text !== text) return current
        const next = Math.min(text.length, current.shown + WRITE_STEP)
        if (next >= text.length) window.clearInterval(timer)
        return { text, shown: next }
      })
    }, WRITE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [text, start, instant])

  if (instant) return { shown: text, writing: false, done: true }
  return {
    shown: text.slice(0, shown),
    writing: start && shown < text.length,
    done: shown >= text.length,
  }
}
