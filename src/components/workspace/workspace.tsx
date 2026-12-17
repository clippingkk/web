'use client'

import IconButton from '@annatarhe/lake-ui/icon-button'
import Sheet from '@annatarhe/lake-ui/sheet'
import {
  BookOpen,
  Compass,
  FileText,
  Highlighter,
  Library,
  type LucideIcon,
  Maximize2,
  Menu as MenuIcon,
  MessageSquare,
  MessagesSquare,
  Minimize2,
  PanelRight,
  PanelRightClose,
  Quote,
  Settings,
  ShieldCheck,
  SquarePen,
  Upload,
  X,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

import { useChatAttach } from '@/components/ai-chat/chat-bridge'
import { useConversations } from '@/components/ai-chat/chat-client'
import type { ShellViewer } from '@/components/shell/types'
import GlobalUpload from '@/components/uploads/global'
import { useTranslation } from '@/i18n/client'
import { isEditableTarget } from '@/lib/dom'
import { cn } from '@/lib/utils'
import {
  MENU_WIDTH,
  PANEL_WIDTH,
  type PanelKind,
  panelMax,
  panelTarget,
  serializeLayout,
  WORKSPACE_COOKIE,
  type WorkspaceLayout,
} from '@/lib/workspace'
import { dashHref } from '@/utils/profile.utils'

import AppMenu from './app-menu'
import ChatPane from './chat-pane'
import ResizeHandle from './resize-handle'
import { useChatSession } from './use-chat-session'
import { usePanelTabs } from './use-panel-tabs'

const KIND_ICONS: Record<PanelKind, LucideIcon> = {
  book: BookOpen,
  clipping: Quote,
  library: Library,
  settings: Settings,
  square: Compass,
  upload: Upload,
  unchecked: Highlighter,
  comments: MessageSquare,
  profile: Highlighter,
  admin: ShieldCheck,
  page: FileText,
}

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

function saveLayout(layout: WorkspaceLayout) {
  document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(
    serializeLayout(layout)
  )}; path=/; max-age=31536000; samesite=lax`
}

type WorkspaceProps = {
  viewer: ShellViewer
  /** From the cookie, so the columns render at their size on the server. */
  initialLayout: WorkspaceLayout
  /** The page beside the chat. */
  children: React.ReactNode
}

/**
 * The signed-in app: the menu, the chat and a panel for whatever the reader
 * opens (docs/workspace.md). The chat lives here, above every page, so a book
 * or a setting opens beside a conversation without interrupting it.
 */
function Workspace({ viewer, initialLayout, children }: WorkspaceProps) {
  const { t } = useTranslation(undefined, 'chat')
  const router = useRouter()
  const pathname = usePathname()
  const target = panelTarget(pathname)
  const panelOpen = target !== null
  // `?c=` and `?ask=1` belong to `/` alone.
  const params = useSearchParams()
  const session = useChatSession({
    conversationId: panelOpen ? null : params.get('c'),
    hasPendingAsk: !panelOpen && params.get('ask') === '1',
    arrivedInPanel: panelOpen,
  })
  const { active } = session
  const { tabs, activeKey, close } = usePanelTabs()
  const conversations = useConversations()

  const [layout, setLayout] = useState(initialLayout)
  const [maximised, setMaximised] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const commit = useCallback(() => saveLayout(layoutRef.current), [])
  const toggleRail = useCallback(() => {
    setLayout((current) => {
      const next = { ...current, rail: !current.rail }
      saveLayout(next)
      return next
    })
  }, [])

  // ⌘B / Ctrl+B folds the menu; ⌘. / Ctrl+. opens and closes the panel.
  const lastTab = tabs.at(-1)
  const togglePanel = useCallback(() => {
    if (panelOpen) {
      setMaximised(false)
      router.push((active.fresh ? '/' : `/?c=${active.id}`) as Route)
    } else if (lastTab) {
      router.push(lastTab.href as Route)
    } else {
      router.push(dashHref(viewer.slug, 'home'))
    }
  }, [panelOpen, active, lastTab, router, viewer.slug])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      if (event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggleRail()
      } else if (event.key === '.' && !isEditableTarget(event.target)) {
        event.preventDefault()
        togglePanel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleRail, togglePanel])

  // On a phone the panel covers the chat: a page asking the chat for
  // something ("Ask in chat" on a book) brings the chat back into view.
  useChatAttach(() => {
    if (panelOpen && !window.matchMedia('(min-width: 64rem)').matches) {
      router.push((active.fresh ? '/' : `/?c=${active.id}`) as Route)
    }
  })

  // A page opened from the drawer shows, and the drawer gets out of the way;
  // a panel that closes comes back at its own width next time.
  const [shownPath, setShownPath] = useState(pathname)
  if (shownPath !== pathname) {
    setShownPath(pathname)
    setDrawer(false)
    if (!panelOpen) setMaximised(false)
  }

  const title = useMemo(() => {
    const found = conversations.data?.pages
      .flatMap((page) => page.items)
      .find((item) => item.id === active.id)
    return found?.title ?? null
  }, [conversations.data, active.id])
  const chatTitle =
    active.fresh && !title
      ? t('sidebar.newChat')
      : title || t('sidebar.untitled')

  const menuWidth = layout.rail ? MENU_WIDTH.rail : layout.menu
  const windowWidth = useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth,
    () => null
  )
  // Before hydration the window is unknown: the panel's own maximum stands.
  const maxPanel =
    windowWidth === null ? PANEL_WIDTH.max : panelMax(windowWidth, menuWidth)

  const selectChat = (id: string) => {
    session.select(id)
    setDrawer(false)
    // On a phone the chat and the panel share the screen: show the chat.
    if (panelOpen && !window.matchMedia('(min-width: 64rem)').matches) {
      router.push(`/?c=${id}` as Route)
    }
  }
  const newChat = () => {
    session.newChat()
    setDrawer(false)
    if (panelOpen && !window.matchMedia('(min-width: 64rem)').matches) {
      router.push('/' as Route)
    }
  }

  const menu = (rail: boolean, onToggleRail?: () => void) => (
    <AppMenu
      viewer={viewer}
      rail={rail}
      onToggleRail={onToggleRail}
      activeChatId={active.id}
      onSelectChat={selectChat}
      onNewChat={newChat}
    />
  )

  return (
    <div
      className="bg-lake-canvas text-lake-fg flex h-dvh overflow-hidden"
      style={
        {
          '--ws-menu': `${menuWidth}px`,
          '--ws-panel': `${layout.panel}px`,
        } as React.CSSProperties
      }
    >
      <a
        href="#main"
        className="rounded-lake-control bg-lake-surface-raised text-lake-fg shadow-lake-overlay sr-only z-50 px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t('workspace.skip')}
      </a>

      {/* the menu: a column from lg up, a drawer below */}
      <aside
        aria-label={t('workspace.menu')}
        className="bg-lake-surface relative z-30 hidden w-(--ws-menu) shrink-0 lg:block"
      >
        {menu(layout.rail, toggleRail)}
      </aside>
      {layout.rail ? (
        <div className="bg-lake-line hidden w-px shrink-0 lg:block" />
      ) : (
        <ResizeHandle
          className="hidden lg:block"
          label={t('workspace.resizeMenu')}
          value={layout.menu}
          min={MENU_WIDTH.min}
          max={MENU_WIDTH.max}
          grows="right"
          onChange={(menu) => setLayout((current) => ({ ...current, menu }))}
          onCommit={commit}
          onToggle={toggleRail}
        />
      )}
      <Sheet
        isOpen={drawer}
        onClose={() => setDrawer(false)}
        side="left"
        width="max-w-72"
        ariaLabel={t('workspace.menu')}
        closeLabel={t('workspace.closeMenu')}
        hideCloseButton
        bodyClassName="p-0"
      >
        {menu(false)}
      </Sheet>

      <main
        id="main"
        className={cn(
          '@container flex min-w-0 flex-1 flex-col',
          // below lg a page in the panel takes the screen; the chat waits
          panelOpen && 'max-lg:hidden',
          maximised && 'lg:hidden'
        )}
      >
        <header className="border-lake-line flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
          <IconButton
            className="lg:hidden"
            variant="ghost"
            label={t('workspace.openMenu')}
            icon={<MenuIcon className="size-5" />}
            onClick={() => setDrawer(true)}
          />
          <h1 className="text-lake-fg min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
            {chatTitle}
          </h1>
          <IconButton
            className="lg:hidden"
            variant="ghost"
            label={t('sidebar.newChat')}
            icon={<SquarePen className="size-5" />}
            onClick={newChat}
          />
          <button
            type="button"
            onClick={togglePanel}
            aria-pressed={panelOpen}
            aria-keyshortcuts="Meta+. Control+."
            className={cn(
              'rounded-lake-control focus-visible:ring-lake-ring hidden h-8 items-center gap-2 px-2.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 lg:inline-flex',
              panelOpen
                ? 'bg-lake-surface-muted text-lake-fg'
                : 'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg'
            )}
          >
            <PanelRight className="size-4" aria-hidden="true" />
            {t('workspace.panel')}
            {tabs.length > 0 ? (
              <span className="text-lake-fg-subtle text-xs tabular-nums">
                {tabs.length}
              </span>
            ) : null}
          </button>
        </header>
        <ChatPane
          key={active.id}
          active={active}
          viewer={viewer}
          onStarted={session.onStarted}
          onTitle={session.onTitle}
          onAnswered={session.onAnswered}
          onMissing={session.newChat}
        />
      </main>

      {panelOpen ? (
        <>
          {maximised ? null : (
            <ResizeHandle
              className="hidden lg:block"
              label={t('workspace.resizePanel')}
              value={Math.min(layout.panel, maxPanel)}
              min={PANEL_WIDTH.min}
              max={maxPanel}
              grows="left"
              onChange={(panel) =>
                setLayout((current) => ({ ...current, panel }))
              }
              onCommit={commit}
            />
          )}
          <section
            aria-label={t('workspace.panel')}
            className={cn(
              'bg-lake-canvas flex min-w-0 flex-col max-lg:flex-1',
              maximised
                ? 'lg:flex-1'
                : 'lg:w-[clamp(340px,var(--ws-panel),calc(100vw-var(--ws-menu)-420px))] lg:shrink-0'
            )}
          >
            <PanelBar
              tabs={tabs}
              activeKey={activeKey}
              maximised={maximised}
              onMaximise={() => setMaximised((value) => !value)}
              onClose={(key) => {
                const next = close(key)
                if (next) {
                  router.push(
                    (next === '/' && !active.fresh
                      ? `/?c=${active.id}`
                      : next) as Route
                  )
                }
              }}
              onClosePanel={togglePanel}
              onOpenMenu={() => setDrawer(true)}
            />
            <PanelBody pathname={pathname}>{children}</PanelBody>
          </section>
        </>
      ) : null}

      <GlobalUpload libraryHref={dashHref(viewer.slug, 'home')} />
    </div>
  )
}

type PanelBarProps = {
  tabs: ReturnType<typeof usePanelTabs>['tabs']
  activeKey: string | null
  maximised: boolean
  onMaximise: () => void
  onClose: (key: string) => void
  onClosePanel: () => void
  onOpenMenu: () => void
}

/** The panel's tab strip and its controls. */
function PanelBar({
  tabs,
  activeKey,
  maximised,
  onMaximise,
  onClose,
  onClosePanel,
  onOpenMenu,
}: PanelBarProps) {
  const { t } = useTranslation(undefined, 'chat')
  const strip = useRef<HTMLDivElement>(null)

  // The showing tab scrolls into view when it changes.
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeKey])

  return (
    <div className="border-lake-line flex h-14 shrink-0 items-center gap-1 border-b pr-2 pl-1">
      <IconButton
        className="lg:hidden"
        variant="ghost"
        label={t('workspace.openMenu')}
        icon={<MenuIcon className="size-5" />}
        onClick={onOpenMenu}
      />
      <nav
        aria-label={t('workspace.tabs')}
        className="min-w-0 flex-1 self-stretch"
      >
        <div
          ref={strip}
          className="no-scrollbar flex h-full items-end gap-0.5 overflow-x-auto pt-2 pl-1"
        >
          {tabs.map((tab) => {
            const Icon = KIND_ICONS[tab.kind]
            const label = tab.title ?? t(`workspace.kind.${tab.kind}`)
            const current = tab.key === activeKey
            return (
              <div
                key={tab.key}
                className={cn(
                  'group relative flex h-full max-w-48 min-w-24 flex-[0_1_auto] items-center rounded-t-lg border border-b-0 transition-colors duration-150',
                  current
                    ? 'bg-lake-surface border-lake-line text-lake-fg'
                    : 'text-lake-fg-muted hover:text-lake-fg border-transparent'
                )}
              >
                <Link
                  href={tab.href as Route}
                  aria-current={current ? 'page' : undefined}
                  title={label}
                  className="focus-visible:ring-lake-ring flex h-full min-w-0 flex-1 items-center gap-2 rounded-t-lg pr-7 pl-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset"
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => onClose(tab.key)}
                  aria-label={t('workspace.closeTab', { title: label })}
                  className={cn(
                    'hover:bg-lake-surface-muted focus-visible:ring-lake-ring absolute right-1 grid size-6 place-items-center rounded-md transition-opacity duration-150 outline-none focus-visible:opacity-100 focus-visible:ring-2',
                    current
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 max-lg:opacity-100'
                  )}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      </nav>
      <IconButton
        className="hidden lg:inline-flex"
        variant="ghost"
        size="sm"
        label={maximised ? t('workspace.restore') : t('workspace.maximise')}
        icon={
          maximised ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )
        }
        onClick={onMaximise}
      />
      <IconButton
        variant="ghost"
        size="sm"
        label={t('workspace.backToChat')}
        icon={
          <>
            <MessagesSquare className="size-4 lg:hidden" />
            <PanelRightClose className="hidden size-4 lg:block" />
          </>
        }
        onClick={onClosePanel}
      />
    </div>
  )
}

/** The page itself, scrolled back to its top when another one shows. */
function PanelBody({
  pathname,
  children,
}: {
  pathname: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [pathname])
  return (
    <div
      ref={ref}
      id="panel"
      className="@container min-h-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto"
    >
      {children}
    </div>
  )
}

export default Workspace
