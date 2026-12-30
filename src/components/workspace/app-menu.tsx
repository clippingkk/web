'use client'

import Kbd from '@annatarhe/lake-ui/kbd'
import Tooltip from '@annatarhe/lake-ui/tooltip'
import { ArrowLeft, ChevronRight, ShieldCheck } from 'lucide-react'
import type { Route } from 'next'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Fragment, useEffect, useState } from 'react'

import {
  DiscoverIcon,
  HighlightsIcon,
  type IconComponent,
  ImportIcon,
  LibraryIcon,
  MenuFoldIcon,
  NewChatIcon,
  SearchIcon,
} from '@/components/icons'
import { SETTINGS_SECTIONS } from '@/components/settings/settings-nav'
import Brand from '@/components/shell/brand'
import LogoMark from '@/components/shell/logo-mark'
import type { ShellViewer } from '@/components/shell/types'
import { useTranslation } from '@/i18n/client'
import { cn } from '@/lib/utils'
import { type DashSection, dashHref } from '@/utils/profile.utils'

import { AccountButton, CreditsButton } from './account-row'
import MenuBooks from './menu-books'
import MenuConversations from './menu-conversations'

const CommandPalette = dynamic(
  () => import('@/components/search/command-palette'),
  { ssr: false }
)

type AppMenuProps = {
  viewer: ShellViewer
  /** Folded to the icon rail. */
  rail: boolean
  onToggleRail?: () => void
  activeChatId: string
  onSelectChat: (id: string) => void
  onNewChat: () => void
}

const row =
  'rounded-lake-control focus-visible:ring-lake-ring flex h-9 w-full items-center gap-2.5 px-2.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2'
const idle = 'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg'
const current = 'bg-lake-surface-muted text-lake-fg font-medium'

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

/**
 * The workspace menu: the library, recent conversations and, one layer down,
 * every settings page. Whatever it opens shows in the panel beside the chat.
 */
function AppMenu({
  viewer,
  rail,
  onToggleRail,
  activeChatId,
  onSelectChat,
  onNewChat,
}: AppMenuProps) {
  const { t } = useTranslation(undefined, 'chat')
  const { t: ts } = useTranslation(undefined, 'settings')
  const { t: tc } = useTranslation(undefined, 'common')
  const pathname = usePathname()
  const inSettings = /^\/dash\/[^/]+\/settings/.test(pathname)
  const [layer, setLayerState] = useState<'main' | 'settings'>(
    inSettings ? 'settings' : 'main'
  )
  // Layers slide only when the reader moves between them, not on arrival.
  const [moved, setMoved] = useState(false)
  const setLayer = (next: 'main' | 'settings') => {
    if (next === layer) return
    setLayerState(next)
    setMoved(true)
  }
  // Opening a settings page shows the layer it belongs to; leaving shows the
  // library again.
  const [wasInSettings, setWasInSettings] = useState(inSettings)
  if (wasInSettings !== inSettings) {
    setWasInSettings(inSettings)
    setLayer(inSettings ? 'settings' : 'main')
  }
  const [booksOpen, setBooksOpen] = useState(true)
  const [highlightsOpen, setHighlightsOpen] = useState(() =>
    /^\/dash\/[^/]+\/(highlights|unchecked|comments)/.test(pathname)
  )
  const [searching, setSearching] = useState(false)
  // The menu fades in when it folds to its rail or opens back out, not on
  // arrival.
  const [shownRail, setShownRail] = useState(rail)
  const [folded, setFolded] = useState(false)
  if (shownRail !== rail) {
    setShownRail(rail)
    setFolded(true)
  }

  // "/" searches, as everywhere else in the app.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const href = (section: DashSection) => dashHref(viewer.slug, section)
  const isAt = (section: DashSection) =>
    pathname === href(section) || pathname.startsWith(`${href(section)}/`)

  const openSettings = () => setLayer('settings')

  // On the rail every icon names itself beside it, with its shortcut.
  const tip = (
    key: string,
    label: string,
    node: React.ReactElement,
    shortcut?: string
  ) =>
    rail ? (
      <Tooltip
        key={key}
        side="right"
        noWrap
        delay={200}
        className="text-lake-fg flex items-center gap-2 py-1.5"
        content={
          <>
            {label}
            {shortcut ? <Kbd>{shortcut}</Kbd> : null}
          </>
        }
      >
        {node}
      </Tooltip>
    ) : (
      <Fragment key={key}>{node}</Fragment>
    )

  const link = (
    section: DashSection,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    className?: string
  ) =>
    tip(
      section,
      label,
      <Link
        href={href(section)}
        aria-current={isAt(section) ? 'page' : undefined}
        aria-label={rail ? label : undefined}
        className={cn(
          row,
          isAt(section) ? current : idle,
          rail && 'justify-center px-0',
          className
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {rail ? null : <span className="truncate">{label}</span>}
      </Link>
    )

  const search = tip(
    'search',
    t('workspace.search'),
    <button
      type="button"
      onClick={() => setSearching(true)}
      aria-keyshortcuts="/"
      aria-label={rail ? t('workspace.search') : undefined}
      className={cn(row, idle, rail && 'justify-center px-0')}
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      {rail ? null : (
        <>
          <span>{t('workspace.search')}</span>
          <Kbd className="ml-auto">/</Kbd>
        </>
      )}
    </button>,
    '/'
  )

  const newChat = tip(
    'new-chat',
    t('sidebar.newChat'),
    <button
      type="button"
      onClick={onNewChat}
      aria-keyshortcuts="Meta+K Control+K"
      aria-label={rail ? t('sidebar.newChat') : undefined}
      className={cn(row, idle, rail && 'justify-center px-0')}
    >
      <NewChatIcon className="size-4 shrink-0" aria-hidden="true" />
      {rail ? null : (
        <>
          <span>{t('sidebar.newChat')}</span>
          <Kbd className="ml-auto">⌘K</Kbd>
        </>
      )}
    </button>,
    '⌘K'
  )

  const footer = (
    <div
      className={cn(
        'border-lake-line flex shrink-0 items-center gap-1 border-t p-2',
        rail && 'flex-col'
      )}
    >
      <AccountButton
        viewer={viewer}
        rail={rail}
        onOpenSettings={openSettings}
      />
      <CreditsButton slug={viewer.slug} rail={rail} />
    </div>
  )

  const palette = searching ? (
    <CommandPalette
      open={searching}
      onClose={() => setSearching(false)}
      viewer={{ id: viewer.id, slug: viewer.slug }}
    />
  ) : null

  if (rail) {
    return (
      <div
        key="rail"
        className={cn('flex h-full min-h-0 flex-col', folded && 'motion-fade')}
      >
        <div className="flex shrink-0 flex-col items-center gap-1 p-2">
          {tip(
            'home',
            'ClippingKK',
            <Link
              href={'/' as Route}
              aria-label="ClippingKK"
              className="rounded-lake-control focus-visible:ring-lake-ring grid size-9 place-items-center outline-none focus-visible:ring-2"
            >
              <LogoMark />
            </Link>
          )}
          {onToggleRail
            ? tip(
                'expand',
                t('workspace.expandMenu'),
                <button
                  type="button"
                  onClick={onToggleRail}
                  aria-label={t('workspace.expandMenu')}
                  aria-keyshortcuts="Meta+B Control+B"
                  className={cn(row, idle, 'justify-center px-0')}
                >
                  <MenuFoldIcon shut className="size-4" aria-hidden="true" />
                </button>
              )
            : null}
        </div>
        <nav
          aria-label={t('workspace.menu')}
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2"
        >
          {newChat}
          {search}
          {link('home', t('workspace.books'), LibraryIcon)}
          {link('highlights', t('workspace.highlights'), HighlightsIcon)}
          {link('square', t('sidebar.discover'), DiscoverIcon)}
          {link('upload', t('workspace.import'), ImportIcon)}
        </nav>
        {footer}
        {palette}
      </div>
    )
  }

  return (
    <div
      key="full"
      className={cn('flex h-full min-h-0 flex-col', folded && 'motion-fade')}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <Brand href={'/' as Route} />
        {onToggleRail ? (
          <Tooltip
            side="bottom"
            noWrap
            delay={200}
            className="text-lake-fg py-1.5"
            content={t('workspace.collapseMenu')}
          >
            <button
              type="button"
              onClick={onToggleRail}
              aria-label={t('workspace.collapseMenu')}
              aria-keyshortcuts="Meta+B Control+B"
              className="text-lake-fg-subtle hover:text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring grid size-8 place-items-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-2"
            >
              <MenuFoldIcon className="size-4" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {layer === 'main' ? (
          <div
            key="main"
            className={cn(
              'flex h-full flex-col gap-5 overflow-y-auto px-2 pb-4',
              moved && 'motion-slide-back'
            )}
          >
            <div className="flex flex-col gap-0.5">
              {newChat}
              {search}
            </div>

            <nav
              aria-label={t('workspace.library')}
              className="flex flex-col gap-0.5"
            >
              <h2 className="type-eyebrow text-lake-fg-subtle px-2.5 pb-1">
                {t('workspace.library')}
              </h2>
              <Disclosure
                label={t('workspace.books')}
                icon={LibraryIcon}
                open={booksOpen}
                onToggle={() => setBooksOpen((open) => !open)}
              >
                <MenuBooks uid={viewer.id} slug={viewer.slug} />
              </Disclosure>
              <Disclosure
                label={t('workspace.highlights')}
                icon={HighlightsIcon}
                open={highlightsOpen}
                onToggle={() => setHighlightsOpen((open) => !open)}
              >
                <div className="flex flex-col">
                  {link('highlights', t('workspace.allHighlights'), Dot, 'h-8')}
                  {link('unchecked', t('workspace.needsBook'), Dot, 'h-8')}
                  {link('comments', t('workspace.comments'), Dot, 'h-8')}
                </div>
              </Disclosure>
              {link('square', t('sidebar.discover'), DiscoverIcon)}
              {link('upload', t('workspace.import'), ImportIcon)}
            </nav>

            <section className="flex flex-col gap-1">
              <h2 className="type-eyebrow text-lake-fg-subtle px-2.5 pb-1">
                {t('workspace.recentChats')}
              </h2>
              <MenuConversations
                activeId={activeChatId}
                onSelect={onSelectChat}
                onNewChat={onNewChat}
              />
            </section>
          </div>
        ) : (
          <div
            key="settings"
            className={cn(
              'flex h-full flex-col gap-1 overflow-y-auto px-2 pb-4',
              moved && 'motion-slide-in'
            )}
          >
            <button
              type="button"
              onClick={() => setLayer('main')}
              className={cn(row, idle, 'mb-1')}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="text-lake-fg font-medium">
                {t('sidebar.settings')}
              </span>
            </button>
            <nav aria-label={ts('nav.label')} className="flex flex-col gap-0.5">
              {SETTINGS_SECTIONS.map(({ key, icon }) =>
                link(`settings/${key}` as DashSection, ts(`nav.${key}`), icon)
              )}
              {viewer.isAdmin
                ? link('admin', tc('shell.userMenu.admin'), ShieldCheck)
                : null}
            </nav>
          </div>
        )}
      </div>

      {footer}
      {palette}
    </div>
  )
}

function Dot({ className }: { className?: string }) {
  return (
    <span className={cn('grid place-items-center', className)}>
      <span className="bg-lake-line-strong size-1 rounded-full" />
    </span>
  )
}

type DisclosureProps = {
  label: string
  icon: IconComponent
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}

function Disclosure({
  label,
  icon: Icon,
  open,
  onToggle,
  children,
}: DisclosureProps) {
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(row, idle)}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate text-left">{label}</span>
        <ChevronRight
          className={cn(
            'text-lake-fg-subtle size-3.5 transition-transform duration-200',
            open && 'rotate-90'
          )}
          aria-hidden="true"
        />
      </button>
      {open ? <div className="motion-rise">{children}</div> : null}
    </div>
  )
}

export default AppMenu
