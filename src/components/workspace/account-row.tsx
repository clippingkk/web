'use client'

import Avatar from '@annatarhe/lake-ui/avatar'
import {
  LogOut,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  UserRoundCog,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useCallback, useEffect, useId, useRef } from 'react'
import { toast } from 'react-hot-toast'

import { longDate } from '@/components/ai-chat/cards/card-utils'
import {
  type CreditBalance,
  useCredits,
} from '@/components/ai-chat/chat-client'
import { CreditsRing, isLow } from '@/components/ai-chat/credits-meter'
import type { ShellViewer } from '@/components/shell/types'
import { useTheme } from '@/components/theme/use-theme'
import { useTranslation } from '@/i18n/client'
import type { ThemePreference } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { resolveMediaUrl } from '@/utils/image'
import profile from '@/utils/profile'
import { dashHref } from '@/utils/profile.utils'

import { useHoverOpen } from './use-hover-open'

const card =
  'rounded-lake-panel border-lake-line bg-lake-surface-raised shadow-lake-overlay text-lake-fg absolute bottom-[calc(100%+0.5rem)] z-40 border text-sm motion-pop'
const item =
  'rounded-lake-control hover:bg-lake-surface-muted focus-visible:ring-lake-ring flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-sm transition-colors duration-150 outline-none focus-visible:ring-2'

/** Closes on Escape and on a press outside `ref`. */
function useDismiss(
  open: boolean,
  close: () => void,
  ref: React.RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open, close, ref])
}

const THEMES: { key: ThemePreference; icon: typeof Sun }[] = [
  { key: 'system', icon: Monitor },
  { key: 'light', icon: Sun },
  { key: 'dark', icon: Moon },
]

type AccountButtonProps = {
  viewer: ShellViewer
  rail: boolean
  /** A press on the row: the Settings layer. */
  onOpenSettings: () => void
}

/**
 * The reader at the foot of the menu. Hovering shows a short account menu;
 * pressing opens Settings. Keyboard users open the menu with the arrow keys.
 */
export function AccountButton({
  viewer,
  rail,
  onOpenSettings,
}: AccountButtonProps) {
  const { t } = useTranslation(undefined, 'common')
  const { t: tc } = useTranslation(undefined, 'chat')
  const { preference, setPreference } = useTheme()
  const { open, setOpen, hover } = useHoverOpen()
  const root = useRef<HTMLDivElement>(null)
  const firstItem = useRef<HTMLAnchorElement>(null)
  const id = useId()
  const close = useCallback(() => setOpen(false), [setOpen])
  useDismiss(open, close, root)

  const onSignOut = useCallback(async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' })
    if (!response.ok) {
      toast.error(t('shell.userMenu.signOutFailed'))
      return
    }
    profile.onLogout()
    toast.success(t('shell.userMenu.signedOut'))
    window.location.assign('/')
  }, [t])

  const avatar = viewer.avatar ? resolveMediaUrl(viewer.avatar) : null

  return (
    <div
      ref={root}
      className="relative min-w-0 flex-1"
      {...hover}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) {
          close()
        }
      }}
    >
      <button
        type="button"
        onClick={() => {
          setOpen(false)
          onOpenSettings()
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
            window.requestAnimationFrame(() => firstItem.current?.focus())
          }
        }}
        aria-expanded={open}
        aria-controls={id}
        aria-label={rail ? viewer.name : undefined}
        title={rail ? viewer.name : undefined}
        className={cn(
          'rounded-lake-control hover:bg-lake-surface-muted focus-visible:ring-lake-ring flex w-full min-w-0 items-center gap-2.5 p-1.5 text-left transition-colors duration-150 outline-none focus-visible:ring-2',
          rail && 'justify-center'
        )}
      >
        <Avatar
          src={avatar}
          name={viewer.name}
          size="sm"
          ring={viewer.isPremium ? 'premium' : 'none'}
        />
        {rail ? null : (
          <span className="flex min-w-0 flex-col">
            <span className="text-lake-fg truncate text-sm font-medium">
              {viewer.name}
            </span>
            <span className="text-lake-fg-subtle text-xs">
              {viewer.isPremium
                ? t('shell.userMenu.premium')
                : tc('credits.plan.free')}
            </span>
          </span>
        )}
      </button>
      {open ? (
        <div id={id} className={cn(card, 'left-0 w-60 p-1.5')}>
          <Link
            ref={firstItem}
            href={dashHref(viewer.slug, 'profile')}
            onClick={close}
            className={item}
          >
            <UserRound
              className="text-lake-fg-muted size-4"
              aria-hidden="true"
            />
            {t('shell.userMenu.profile')}
          </Link>
          <button
            type="button"
            onClick={() => {
              close()
              onOpenSettings()
            }}
            className={item}
          >
            <Settings
              className="text-lake-fg-muted size-4"
              aria-hidden="true"
            />
            {t('shell.userMenu.settings')}
          </button>
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
            <span className="text-lake-fg-muted text-sm">
              {t('shell.userMenu.theme')}
            </span>
            <div
              aria-label={t('shell.userMenu.theme')}
              className="bg-lake-surface-muted flex gap-0.5 rounded-lg p-0.5"
            >
              {THEMES.map(({ key, icon: Icon }) => {
                const label = t(
                  `shell.userMenu.theme${key[0].toUpperCase()}${key.slice(1)}`
                )
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={preference === key}
                    aria-label={label}
                    title={label}
                    onClick={() => setPreference(key)}
                    className={cn(
                      'focus-visible:ring-lake-ring grid size-7 place-items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2',
                      preference === key
                        ? 'bg-lake-surface-raised text-lake-fg shadow-lake-card'
                        : 'text-lake-fg-muted hover:text-lake-fg'
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </div>
          <div className="bg-lake-line my-1 h-px" />
          <button
            type="button"
            onClick={() => window.location.assign('/api/auth/account')}
            className={item}
          >
            <UserRoundCog
              className="text-lake-fg-muted size-4"
              aria-hidden="true"
            />
            {t('shell.userMenu.account')}
          </button>
          {viewer.isAdmin ? (
            <Link
              href={dashHref(viewer.slug, 'admin')}
              onClick={close}
              className={item}
            >
              <ShieldCheck
                className="text-lake-fg-muted size-4"
                aria-hidden="true"
              />
              {t('shell.userMenu.admin')}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => void onSignOut()}
            className={cn(item, 'text-lake-danger')}
          >
            <LogOut className="size-4" aria-hidden="true" />
            {t('shell.userMenu.signOut')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

type CreditsButtonProps = {
  slug: string
  rail: boolean
}

/** The credits left as a ring; hover, focus or press for the details. */
export function CreditsButton({ slug, rail }: CreditsButtonProps) {
  const { t } = useTranslation(undefined, 'chat')
  const credits = useCredits()
  const { open, setOpen, hover } = useHoverOpen()
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = useCallback(() => setOpen(false), [setOpen])
  useDismiss(open, close, root)

  const balance = credits.data
  const label = balance ? t('credits.meter', balance) : t('credits.label')

  return (
    <div
      ref={root}
      className="relative shrink-0"
      {...hover}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) {
          close()
        }
      }}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) setOpen(true)
        }}
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        className={cn(
          'rounded-lake-control hover:bg-lake-surface-muted focus-visible:ring-lake-ring grid size-10 place-items-center transition-colors duration-150 outline-none focus-visible:ring-2',
          balance && isLow(balance) && 'text-lake-warning'
        )}
      >
        {balance ? (
          <span className="relative grid place-items-center">
            <CreditsRing balance={balance} size={28} />
            <span className="absolute text-[0.5625rem] font-semibold tabular-nums">
              {balance.remaining > 999 ? '999+' : balance.remaining}
            </span>
          </span>
        ) : (
          <span className="bg-lake-surface-muted motion-shimmer size-7 rounded-full" />
        )}
      </button>
      {open ? (
        <div
          id={id}
          className={cn(card, rail ? 'left-0' : 'right-0', 'w-60 p-4')}
        >
          {balance ? (
            <CreditsDetails balance={balance} slug={slug} onNavigate={close} />
          ) : (
            <p className="text-lake-fg-muted text-sm">
              {credits.isError
                ? t('workspace.creditsFailed')
                : t('thread.writing')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}

function CreditsDetails({
  balance,
  slug,
  onNavigate,
}: {
  balance: CreditBalance
  slug: string
  onNavigate: () => void
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const share = balance.granted > 0 ? balance.remaining / balance.granted : 0
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="type-eyebrow text-lake-fg-subtle">
          {t('credits.label')}
        </span>
        <span className="text-lake-fg-muted text-xs">
          {t(`credits.plan.${balance.plan}`)}
        </span>
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className="font-reading text-2xl font-semibold tabular-nums">
          {balance.remaining}
        </span>
        <span className="text-lake-fg-muted text-sm">
          {t('workspace.creditsOf', { count: balance.granted })}
        </span>
      </p>
      <span className="bg-lake-surface-muted block h-1.5 overflow-hidden rounded-full">
        <span
          className={cn(
            'block h-full rounded-full transition-[width] duration-500 ease-[var(--ck-ease-soft)]',
            isLow(balance) ? 'bg-lake-warning' : 'bg-lake-accent-text'
          )}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </span>
      <dl className="text-lake-fg-muted grid grid-cols-[1fr_auto] gap-y-1 text-xs [&_dd]:text-right">
        <dt>{t('workspace.creditsUsed')}</dt>
        <dd className="text-lake-fg tabular-nums">{balance.used}</dd>
        <dt>{t('workspace.creditsRefill')}</dt>
        <dd className="text-lake-fg">
          {balance.plan === 'premium'
            ? t('workspace.creditsRenewal')
            : longDate(balance.resetsAt, i18n.language)}
        </dd>
      </dl>
      <div className="flex gap-2">
        <Link
          href={dashHref(slug, 'settings/credits')}
          onClick={onNavigate}
          className="rounded-lake-control border-lake-line-strong hover:bg-lake-surface-muted focus-visible:ring-lake-ring flex h-8 flex-1 items-center justify-center border text-xs font-medium transition-colors duration-150 outline-none focus-visible:ring-2"
        >
          {t('workspace.seeUsage')}
        </Link>
        {balance.plan === 'free' ? (
          <Link
            href={'/pricing' as Route}
            onClick={onNavigate}
            className="rounded-lake-control bg-lake-accent text-lake-accent-fg hover:bg-lake-accent-hover focus-visible:ring-lake-ring flex h-8 flex-1 items-center justify-center text-xs font-medium transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            {t('credits.seePremium')}
          </Link>
        ) : null}
      </div>
    </div>
  )
}
