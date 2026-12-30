'use client'

import Badge from '@annatarhe/lake-ui/badge'
import SegmentedControl from '@annatarhe/lake-ui/segmented-control'
import { Quote } from 'lucide-react'
import {
  type CSSProperties,
  startTransition,
  useEffect,
  useRef,
  useState,
} from 'react'

import { AskIcon } from '@/components/icons'
import { useWrittenText } from '@/components/motion/use-written-text'
import { ViewTransition } from '@/components/motion/view-transition'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Sample answers for the marketing pages, written in `ai.json` under
 * `examples`. They show what the real features return (cited, built from the
 * reader's own highlights) and are always labelled as examples.
 */
export const AI_EXAMPLES = {
  summary: 3,
  passage: 2,
  next: 2,
} as const

export type AIExampleKey = keyof typeof AI_EXAMPLES

const EXAMPLE_KEYS = Object.keys(AI_EXAMPLES) as AIExampleKey[]

function canObserve() {
  return typeof IntersectionObserver !== 'undefined'
}

/** True once the element has been on screen, so an answer is written where it's seen. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || seen || !canObserve()) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold: 0.4 }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [seen])
  // Without an observer, write at once; the server never starts writing.
  return [
    ref,
    seen || (typeof window !== 'undefined' && !canObserve()),
  ] as const
}

type AIExampleAnswerProps = {
  example: AIExampleKey
  /** Overrides the example's own label, e.g. "Book summary · Walden". */
  label?: string
  start: boolean
}

/** An AI answer being written out, then the highlights it cites. */
export function AIExampleAnswer({
  example,
  label,
  start,
}: AIExampleAnswerProps) {
  const { t } = useTranslation(undefined, 'ai')
  const answer = t(`examples.${example}.answer`)
  const { shown, writing, done } = useWrittenText(answer, start)
  const refs = Array.from({ length: AI_EXAMPLES[example] }, (_, index) =>
    t(`examples.${example}.ref${index + 1}`)
  )
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="type-eyebrow text-lake-accent-text flex items-center gap-1.5">
          <AskIcon aria-hidden="true" className="size-3.5" />
          {label ?? t(`examples.${example}.label`)}
        </p>
        <span className="flex items-center gap-2">
          {writing ? (
            <span className="type-meta">{t('examples.writing')}</span>
          ) : null}
          <Badge tone="neutral" variant="outline" size="sm">
            {t('examples.label')}
          </Badge>
        </span>
      </div>
      {/* Screen readers get the whole answer once, not each step of it. */}
      <p className="sr-only">{answer}</p>
      <p
        aria-hidden="true"
        className="type-body text-lake-fg min-h-[7.5em] leading-relaxed"
      >
        {shown}
        {writing ? <span className="write-caret" /> : null}
      </p>
      <ul
        aria-label={t('examples.label')}
        className={cn(
          'flex flex-wrap gap-2 transition-opacity duration-200',
          done ? 'opacity-100' : 'opacity-0'
        )}
      >
        {refs.map((ref, index) => (
          <li
            key={ref}
            style={{ '--i': index } as CSSProperties}
            className={cn(
              'border-lake-line text-lake-fg-muted rounded-lake-control flex items-center gap-1.5 border px-2.5 py-1 text-xs',
              done && 'motion-rise'
            )}
          >
            <Quote aria-hidden="true" className="size-3" />
            {ref}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One example, written out once it scrolls into view (the success page's AI card). */
export function AIExampleCard({
  example,
  label,
  className,
}: {
  example: AIExampleKey
  label?: string
  className?: string
}) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <div
      ref={ref}
      className={cn(
        'bg-lake-surface-muted rounded-lake-panel border-lake-line border p-5',
        className
      )}
    >
      <AIExampleAnswer example={example} label={label} start={seen} />
    </div>
  )
}

/**
 * The pricing page's three examples: a book summary, a note on one passage
 * and what to read next. Switching runs as a Transition, so the panel
 * crossfades (`ck-ai-demo`) before the new answer writes itself out.
 */
export default function AIExamples() {
  const { t } = useTranslation(undefined, 'ai')
  const [example, setExample] = useState<AIExampleKey>('passage')
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <div ref={ref} className="flex flex-col gap-4">
      <SegmentedControl
        aria-label={t('examples.tabs')}
        options={EXAMPLE_KEYS.map((key) => ({
          value: key,
          label: t(`examples.${key}.label`),
        }))}
        value={example}
        onValueChange={(next) => startTransition(() => setExample(next))}
        fullWidth
      />
      <ViewTransition name="ck-ai-demo">
        <figure className="bg-lake-surface rounded-lake-panel border-lake-line shadow-lake-card flex flex-col gap-5 border p-6">
          <figcaption className="flex flex-col gap-2">
            <span className="type-meta">{t(`examples.${example}.source`)}</span>
            <blockquote className="type-quote text-lake-fg">
              <mark className="marker">{t(`examples.${example}.quote`)}</mark>
            </blockquote>
          </figcaption>
          <div className="border-lake-line border-t pt-5">
            <AIExampleAnswer key={example} example={example} start={seen} />
          </div>
        </figure>
      </ViewTransition>
    </div>
  )
}
