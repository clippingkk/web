'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type CSSProperties,
} from 'react'

import { cn } from '@/lib/utils'

/** False for previews and for readers who asked for less motion. */
export const WrappedMotion = createContext(true)

const easeOut = (t: number) => 1 - (1 - t) ** 4

type CountUpProps = {
  value: number
  format: (value: number) => string
}

/** A figure that counts up once its page has turned. */
export function CountUp({ value, format }: CountUpProps) {
  const animate = useContext(WrappedMotion)
  const [shown, setShown] = useState(value)

  useEffect(() => {
    if (!animate || value <= 0) return
    const duration = Math.min(1700, 800 + value * 3)
    // Wait out the page turn; the figure is still invisible until then.
    const start = performance.now() + 420
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      setShown(Math.round(value * easeOut(t)))
      if (t < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [animate, value])

  return (
    <span className="tabular-nums">
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}

/** The stagger position of a line: `{...rise(2)}`. */
export function rise(index: number, className?: string) {
  return {
    className: cn('wr-rise', className),
    style: { '--i': index } as CSSProperties,
  }
}

export const eyebrowClass =
  'wr-text-12 font-semibold tracking-[0.14em] text-(--wr-muted) uppercase'
export const titleClass =
  'font-reading wr-text-46 leading-[1.1] font-bold text-balance'

type BarsProps = {
  values: readonly number[]
  /** One under each bar; leave out for a bare sparkline. */
  labels?: readonly string[]
  /** What a screen reader hears instead of the bars. */
  summary: string
  /** Show each bar's value above it. */
  showValues?: boolean
  format?: (value: number) => string
  /** Which bar takes the accent; defaults to the tallest. */
  peak?: number
  className?: string
}

/** A column chart whose bars grow from the baseline, left to right. */
export function Bars(props: BarsProps) {
  const { values, labels, summary, showValues, format, className } = props
  const max = Math.max(1, ...values)
  const peak =
    props.peak ??
    values.reduce((best, v, i) => (v > values[best] ? i : best), 0)
  return (
    <figure aria-label={summary} className={cn('m-0 flex', className)}>
      <div aria-hidden="true" className="flex min-w-0 flex-1 items-stretch">
        {values.map((value, index) => {
          const ratio = Math.max(0.012, value / max)
          // Room above the tallest bar for its value.
          const track = showValues ? '(100% - var(--u) * 24)' : '100%'
          return (
            <div
              key={index}
              className="wr-gap-8 flex min-w-0 flex-1 flex-col items-center"
            >
              <div className="relative min-h-0 w-full flex-1">
                {showValues ? (
                  <span
                    {...rise(
                      index,
                      cn(
                        'wr-text-13 absolute inset-x-0 text-center font-semibold tabular-nums',
                        index === peak
                          ? 'text-(--wr-peak)'
                          : 'text-(--wr-muted)'
                      )
                    )}
                    style={
                      {
                        '--i': index,
                        bottom: `calc(${track} * ${ratio} + var(--u) * 6)`,
                      } as CSSProperties
                    }
                  >
                    {format ? format(value) : value}
                  </span>
                ) : null}
                <span
                  className={cn(
                    'wr-grow-y absolute inset-x-0 bottom-0 block rounded-t-[calc(var(--u)*3)]',
                    index === peak ? 'bg-(--wr-peak)' : 'bg-(--wr-bar)'
                  )}
                  style={
                    {
                      '--i': index,
                      height: `calc(${track} * ${ratio})`,
                    } as CSSProperties
                  }
                />
              </div>
              {labels ? (
                <span className="wr-text-12 font-semibold text-(--wr-muted)">
                  {labels[index]}
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
    </figure>
  )
}
