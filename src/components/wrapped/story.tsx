'use client'

import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import toast from 'react-hot-toast'

import { LinkIcon, ShareIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/client'
import { toHtmlLang } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { wrappedHref } from '@/lib/wrapped/href'
import {
  wrappedPages,
  type WrappedPage,
  type WrappedView,
} from '@/lib/wrapped/view'

import { wrappedFormat, type WrappedFormat } from './format'
import { closeInApp } from './native'
import {
  BookPage,
  CoverPage,
  HabitsPage,
  NumbersPage,
  PassagePage,
  RhythmPage,
  ShelfPage,
  SummaryCard,
  TopPage,
} from './pages'
import { rise, WrappedMotion } from './parts'
import { shareWrappedCard } from './share'
import { useReducedMotion } from './use-reduced-motion'

// Names and titles go through React, which escapes them already.
const raw = { interpolation: { escapeValue: false } } as const

type Ground = 'ink' | 'paper' | 'blue' | 'marker'

const GROUNDS: Record<WrappedPage, Ground> = {
  cover: 'ink',
  numbers: 'paper',
  rhythm: 'blue',
  book: 'marker',
  top: 'paper',
  shelf: 'ink',
  habits: 'paper',
  passage: 'blue',
  summary: 'paper',
}

/** Two pages in a row never share a ground, whichever pages a year has. */
function groundsFor(pages: readonly WrappedPage[]): Ground[] {
  const grounds: Ground[] = []
  for (const page of pages) {
    const wanted = GROUNDS[page]
    const before = grounds[grounds.length - 1]
    grounds.push(
      wanted !== before ? wanted : wanted === 'paper' ? 'ink' : 'paper'
    )
  }
  return grounds
}

/** How long a page stays up before the story moves on. */
const DWELL_MS: Partial<Record<WrappedPage, number>> = { passage: 11_000 }
const DEFAULT_DWELL_MS = 7000

const controlRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-(--wr-fg) focus-visible:ring-offset-2 focus-visible:ring-offset-(--wr-bg)'

type WrappedStoryProps = {
  view: WrappedView
  /** Years the reader has highlights in, newest first. */
  years: number[]
  /** The classic report for the same year. */
  reportHref: Route
}

type Turn = { index: number; from: number | null; back: boolean }

function WrappedStory({ view, years, reportHref }: WrappedStoryProps) {
  const { t, i18n } = useTranslation(undefined, 'report')
  const router = useRouter()
  const reduced = useReducedMotion()
  const format = useMemo(
    () => wrappedFormat(toHtmlLang(i18n.language)),
    [i18n.language]
  )
  const pages = useMemo(() => wrappedPages(view), [view])
  const grounds = useMemo(() => groundsFor(pages), [pages])
  const last = pages.length - 1

  const [turn, setTurn] = useState<Turn>({ index: 0, from: null, back: false })
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  // A control inside a page is replaced when the page turns; this says which
  // one of the new page should take the focus it had.
  const focusNext = useRef<'next' | 'previous' | null>(null)
  const { index } = turn

  const go = useCallback(
    (to: number) =>
      setTurn((current) =>
        to < 0 || to > last || to === current.index
          ? current
          : { index: to, from: current.index, back: to < current.index }
      ),
    [last]
  )
  const next = useCallback(() => go(index + 1), [go, index])
  const previous = useCallback(() => go(index - 1), [go, index])
  const settle = useCallback(
    () => setTurn((current) => ({ ...current, from: null })),
    []
  )

  const close = useCallback(() => {
    if (!closeInApp()) router.push(reportHref)
  }, [router, reportHref])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const onControl = !!target?.closest('button, a, input, textarea, select')
      if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft') previous()
      else if (event.key === 'Escape') close()
      else if (event.key === ' ' && !onControl) {
        event.preventDefault()
        setPaused((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, previous, close])

  // A turn that never reports its end (a backgrounded tab) must not leave
  // the old page mounted underneath.
  useEffect(() => {
    if (turn.from === null) return
    const timer = setTimeout(settle, 1400)
    return () => clearTimeout(timer)
  }, [turn, settle])

  // Nobody reads a page in a tab they cannot see.
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden)
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const autoplay = !reduced && index < last
  const playing = autoplay && !paused && !held && !hidden

  const frame = (at: number, role: 'live' | 'leaving' | 'preview') => {
    const page = pages[at]
    const live = role === 'live'
    return (
      <PageFrame
        key={`${role}-${at}`}
        ground={grounds[at]}
        index={at}
        total={pages.length}
        year={view.year}
        dwell={DWELL_MS[page] ?? DEFAULT_DWELL_MS}
        clock={
          live
            ? autoplay
              ? 'playing'
              : 'done'
            : role === 'leaving'
              ? 'done'
              : 'idle'
        }
        playing={playing}
        className={cn(
          live &&
            (turn.from === null
              ? at === 0 && 'wr-first'
              : turn.back
                ? 'wr-turn-prev'
                : 'wr-turn-next'),
          role === 'leaving' && (turn.back ? 'wr-leave-prev' : 'wr-leave-next'),
          role === 'preview' && 'wr-still'
        )}
        inert={!live}
        focusNext={live ? focusNext : undefined}
        nextLabel={
          at === 0
            ? t('wrapped.controls.begin')
            : at === last
              ? t('wrapped.controls.replay')
              : t('wrapped.controls.next')
        }
        onNext={() => {
          focusNext.current = 'next'
          if (at === last) go(0)
          else next()
        }}
        onPrevious={() => {
          focusNext.current = 'previous'
          previous()
        }}
        onTap={(side) => (side === 'next' ? next() : previous())}
        onHold={setHeld}
        onClockEnd={next}
        onTurnEnd={settle}
        onClose={close}
        onTogglePause={() => setPaused((value) => !value)}
        paused={paused}
        showPause={autoplay}
      >
        <WrappedMotion.Provider value={live && !reduced}>
          <PageBody
            page={page}
            view={view}
            format={format}
            reportHref={reportHref}
            onInteract={() => setPaused(true)}
          />
        </WrappedMotion.Provider>
      </PageFrame>
    )
  }

  return (
    <div className="wr-root wr-ink flex h-dvh flex-col overflow-hidden bg-(--wr-bg) text-(--wr-fg)">
      <h1 className="sr-only">
        {t('wrapped.title', { name: view.owner.name, year: view.year, ...raw })}
      </h1>
      <p aria-live="polite" className="sr-only">
        {t('wrapped.controls.page', {
          current: index + 1,
          total: pages.length,
        })}
      </p>

      <header className="hidden flex-wrap items-center justify-between gap-3 border-b border-(--wr-line) px-6 py-3 md:flex">
        <p className="text-[0.9375rem] font-semibold">
          ClippingKK{' '}
          <span className="font-normal text-(--wr-muted)">
            · {t('wrapped.label')}
          </span>
        </p>
        {years.length > 1 ? (
          <nav
            aria-label={t('wrapped.controls.years')}
            className="rounded-lake-panel flex gap-1 border border-(--wr-line) p-1"
          >
            {years.map((year) => (
              <Link
                key={year}
                href={wrappedHref(year, view.owner.id)}
                aria-current={year === view.year ? 'page' : undefined}
                className={cn(
                  'rounded-lake-control flex h-9 items-center px-3.5 text-sm font-semibold tabular-nums transition-colors duration-150',
                  controlRing,
                  year === view.year
                    ? 'bg-(--wr-fg) text-(--wr-bg)'
                    : 'text-(--wr-muted) hover:text-(--wr-fg)'
                )}
              >
                {year}
              </Link>
            ))}
          </nav>
        ) : null}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => go(last)}
            className={cn(
              'rounded-lake-control bg-lake-accent text-lake-accent-fg hover:bg-lake-accent-hover h-10 px-4 text-sm font-semibold transition-colors duration-150',
              controlRing
            )}
          >
            {t('wrapped.controls.share')}
          </button>
          <Link
            href={reportHref}
            className={cn(
              'rounded-lake-control flex h-10 items-center border border-(--wr-line) px-3.5 text-sm font-semibold transition-colors duration-150 hover:border-(--wr-muted)',
              controlRing
            )}
          >
            {t('wrapped.controls.fullReport')}
          </Link>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center md:gap-6 md:px-4 md:pt-7 md:pb-3 lg:gap-8">
        <Preview show={index > 0}>
          {index > 0 ? frame(index - 1, 'preview') : null}
        </Preview>
        <StageArrow
          label={t('wrapped.controls.previous')}
          disabled={index === 0}
          onClick={previous}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </StageArrow>
        <section
          aria-roledescription="carousel"
          aria-label={t('wrapped.label')}
          className="wr-stage md:rounded-lake-panel relative h-full w-full overflow-hidden md:aspect-[390/844] md:max-h-[844px] md:w-auto"
        >
          {turn.from !== null ? frame(turn.from, 'leaving') : null}
          {frame(index, 'live')}
        </section>
        <StageArrow
          label={t('wrapped.controls.next')}
          disabled={index === last}
          onClick={next}
        >
          <ArrowRight aria-hidden="true" className="size-5" />
        </StageArrow>
        <Preview show={index < last}>
          {index < last ? frame(index + 1, 'preview') : null}
        </Preview>
      </main>
      <p className="hidden px-4 pb-4 text-center text-[0.8125rem] text-(--wr-muted) md:block">
        {t('wrapped.controls.hint')}
      </p>
    </div>
  )
}

function StageArrow(props: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className={cn(
        'hidden size-12 shrink-0 items-center justify-center rounded-full border border-(--wr-line) transition-[opacity,border-color] duration-200 hover:border-(--wr-muted) disabled:opacity-0 md:flex',
        controlRing
      )}
    >
      {props.children}
    </button>
  )
}

/** The neighbouring page, small and dimmed, beside the stage on wide screens. */
function Preview({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'wr-stage rounded-lake-panel relative hidden aspect-[390/844] w-[12.5rem] shrink-0 overflow-hidden transition-opacity duration-500 lg:block',
        show ? 'opacity-40' : 'opacity-0'
      )}
    >
      {children}
    </div>
  )
}

type PageFrameProps = {
  ground: Ground
  index: number
  total: number
  year: number
  dwell: number
  /** The segment for this page: filling, full, or untouched. */
  clock: 'playing' | 'done' | 'idle'
  playing: boolean
  paused: boolean
  showPause: boolean
  className?: string | false
  inert: boolean
  focusNext?: { current: 'next' | 'previous' | null }
  nextLabel: string
  onNext: () => void
  onPrevious: () => void
  onTap: (side: 'next' | 'previous') => void
  onHold: (held: boolean) => void
  onClockEnd: () => void
  onTurnEnd: () => void
  onClose: () => void
  onTogglePause: () => void
  children: ReactNode
}

/** One page of the story with its own clock, header and footer. */
function PageFrame(props: PageFrameProps) {
  const { t } = useTranslation(undefined, 'report')
  const { ground, index, total, clock, focusNext } = props
  const press = useRef<{ x: number; at: number } | null>(null)

  const takeFocus =
    (control: 'next' | 'previous') => (node: HTMLElement | null) => {
      if (!node || focusNext?.current !== control) return
      focusNext.current = null
      node.focus({ preventScroll: true })
    }

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    press.current = { x: event.clientX, at: event.timeStamp }
    event.currentTarget.setPointerCapture(event.pointerId)
    props.onHold(true)
  }
  const onPointerUp =
    (side: 'next' | 'previous') => (event: PointerEvent<HTMLButtonElement>) => {
      const start = press.current
      press.current = null
      props.onHold(false)
      if (!start) return
      const moved = event.clientX - start.x
      // A swipe turns the way it points; a short tap turns by its side;
      // anything longer was a hold to read, and only resumes the clock.
      if (Math.abs(moved) > 40) props.onTap(moved < 0 ? 'next' : 'previous')
      else if (event.timeStamp - start.at < 350) props.onTap(side)
    }
  const onPointerCancel = () => {
    press.current = null
    props.onHold(false)
  }

  const onAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (/^wr-(turn|fade)/.test(event.animationName)) props.onTurnEnd()
  }

  const zone = (side: 'next' | 'previous') => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp(side)}
      onPointerCancel={onPointerCancel}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        'absolute inset-y-0 touch-pan-y select-none',
        side === 'previous' ? 'left-0 w-[32%]' : 'right-0 w-[68%]'
      )}
    />
  )

  return (
    <section
      inert={props.inert}
      aria-hidden={props.inert || undefined}
      aria-roledescription="slide"
      aria-label={t('wrapped.controls.page', { current: index + 1, total })}
      onAnimationEnd={onAnimationEnd}
      className={cn('wr-page flex flex-col', `wr-${ground}`, props.className)}
      style={
        {
          '--wr-dwell': `${props.dwell}ms`,
          padding:
            'calc(var(--u) * 16 + env(safe-area-inset-top)) calc(var(--u) * 24) calc(var(--u) * 28 + env(safe-area-inset-bottom))',
        } as CSSProperties
      }
    >
      {zone('previous')}
      {zone('next')}

      <div aria-hidden="true" className="wr-gap-4 relative flex">
        {Array.from({ length: total }, (_, at) => (
          <span
            key={at}
            data-state={at < index ? 'done' : at === index ? clock : 'idle'}
            className="wr-seg h-[calc(var(--u)*3)] flex-1 overflow-hidden rounded-full bg-(--wr-line)"
          >
            <span
              style={{
                animationPlayState: props.playing ? 'running' : 'paused',
              }}
              onAnimationEnd={
                at === index && clock === 'playing'
                  ? props.onClockEnd
                  : undefined
              }
            />
          </span>
        ))}
      </div>

      <div className="wr-mt-8 relative flex items-center justify-between">
        <p className="wr-text-13 font-semibold tracking-[0.02em]">
          ClippingKK · {props.year}
        </p>
        <div className="flex items-center">
          {props.showPause ? (
            <button
              type="button"
              aria-label={t(
                props.paused
                  ? 'wrapped.controls.play'
                  : 'wrapped.controls.pause'
              )}
              aria-pressed={props.paused}
              onClick={props.onTogglePause}
              className={cn(
                'wr-size-44 flex items-center justify-center rounded-full',
                controlRing
              )}
            >
              {props.paused ? (
                <Play aria-hidden="true" className="wr-size-18" />
              ) : (
                <Pause aria-hidden="true" className="wr-size-18" />
              )}
            </button>
          ) : null}
          <button
            type="button"
            aria-label={t('wrapped.controls.close')}
            onClick={props.onClose}
            className={cn(
              'wr-size-44 flex items-center justify-center rounded-full',
              controlRing
            )}
            style={{ marginRight: 'calc(var(--u) * -12)' }}
          >
            <X aria-hidden="true" className="wr-size-20" />
          </button>
        </div>
      </div>

      <div className="wr-body wr-gap-28 pointer-events-none relative flex min-h-0 flex-1 flex-col justify-center">
        {props.children}
      </div>

      <div className="relative flex items-center justify-between">
        <button
          type="button"
          ref={takeFocus('previous')}
          aria-label={t('wrapped.controls.previous')}
          onClick={props.onPrevious}
          disabled={index === 0}
          className={cn(
            'wr-size-44 flex items-center justify-center rounded-full border border-(--wr-line) disabled:invisible',
            controlRing
          )}
        >
          <ArrowLeft aria-hidden="true" className="wr-size-18" />
        </button>
        <span className="wr-text-13 text-(--wr-muted) tabular-nums">
          {index + 1} / {total}
        </span>
        <button
          type="button"
          ref={takeFocus('next')}
          onClick={props.onNext}
          className={cn(
            'wr-gap-6 wr-h-44 wr-px-18 wr-text-15 flex items-center rounded-full bg-(--wr-fg) font-semibold text-(--wr-bg)',
            controlRing
          )}
        >
          {props.nextLabel}
          {index < total - 1 ? (
            <ArrowRight aria-hidden="true" className="wr-size-18" />
          ) : null}
        </button>
      </div>
    </section>
  )
}

type PageBodyProps = {
  page: WrappedPage
  view: WrappedView
  format: WrappedFormat
  reportHref: Route
  onInteract: () => void
}

function PageBody({
  page,
  view,
  format,
  reportHref,
  onInteract,
}: PageBodyProps) {
  const shared = { view, format }
  switch (page) {
    case 'cover':
      return <CoverPage {...shared} />
    case 'numbers':
      return <NumbersPage {...shared} />
    case 'rhythm':
      return <RhythmPage {...shared} />
    case 'book':
      return <BookPage {...shared} />
    case 'top':
      return <TopPage {...shared} />
    case 'shelf':
      return <ShelfPage {...shared} />
    case 'habits':
      return <HabitsPage {...shared} />
    case 'passage':
      return <PassagePage {...shared} onInteract={onInteract} />
    case 'summary':
      return <SummaryPage {...shared} reportHref={reportHref} />
  }
}

function SummaryPage(props: {
  view: WrappedView
  format: WrappedFormat
  reportHref: Route
}) {
  const { view, format, reportHref } = props
  const { t } = useTranslation(undefined, 'report')
  const card = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)

  const share = async () => {
    if (!card.current || busy) return
    setBusy(true)
    try {
      const outcome = await shareWrappedCard(card.current, {
        fileName: `clippingkk-${view.year}.png`,
        title: t('wrapped.title', {
          name: view.owner.name,
          year: view.year,
          ...raw,
        }),
      })
      if (outcome === 'saved') toast.success(t('wrapped.summary.saved'))
    } catch (error) {
      console.error('wrapped: share failed', error)
      toast.error(t('wrapped.summary.failed'))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    const url = new URL(
      wrappedHref(view.year, view.owner.id),
      window.location.origin
    )
    try {
      await navigator.clipboard.writeText(url.toString())
      toast.success(t('wrapped.summary.copied'))
    } catch {
      toast.error(t('wrapped.summary.copyFailed'))
    }
  }

  return (
    <>
      <div {...rise(0)}>
        <SummaryCard view={view} format={format} cardRef={card} />
      </div>
      <div {...rise(1, 'wr-gap-12 pointer-events-auto flex flex-col')}>
        <div className="wr-gap-12 flex">
          <button
            type="button"
            onClick={share}
            disabled={busy}
            className={cn(
              'wr-gap-8 wr-h-48 wr-text-16 wr-rounded-8 flex flex-1 items-center justify-center bg-(--wr-blue) font-semibold text-white transition-opacity duration-150 disabled:opacity-60',
              controlRing
            )}
          >
            <ShareIcon aria-hidden="true" className="wr-size-18" />
            {t(busy ? 'wrapped.summary.busy' : 'wrapped.summary.shareImage')}
          </button>
          <button
            type="button"
            onClick={copy}
            className={cn(
              'wr-gap-8 wr-h-48 wr-text-16 wr-rounded-8 flex flex-1 items-center justify-center border border-(--wr-line) font-semibold',
              controlRing
            )}
          >
            <LinkIcon aria-hidden="true" className="wr-size-18" />
            {t('wrapped.summary.copyLink')}
          </button>
        </div>
        <Link
          href={reportHref}
          className={cn(
            'wr-h-44 wr-text-15 wr-rounded-8 flex items-center self-center font-semibold underline underline-offset-4',
            controlRing
          )}
        >
          {t('wrapped.summary.fullReport')}
        </Link>
      </div>
    </>
  )
}

export default WrappedStory
