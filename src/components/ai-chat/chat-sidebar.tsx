'use client'

import Button from '@annatarhe/lake-ui/button'
import ConfirmDialog from '@annatarhe/lake-ui/confirm-dialog'
import InputField from '@annatarhe/lake-ui/form-input-field'
import Kbd from '@annatarhe/lake-ui/kbd'
import Menu from '@annatarhe/lake-ui/menu'
import Modal from '@annatarhe/lake-ui/modal'
import {
  BookOpen,
  Compass,
  Ellipsis,
  PencilLine,
  SquarePen,
  Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'

import Brand from '@/components/shell/brand'
import type { ShellViewer } from '@/components/shell/types'
import UserMenu from '@/components/shell/user-menu'
import { useTranslation } from '@/i18n/client'
import { type ConversationSummary, MAX_TITLE_LENGTH } from '@/lib/ai/chat'
import { cn } from '@/lib/utils'
import { dashHref } from '@/utils/profile.utils'

import {
  chatFetch,
  useConversations,
  useCredits,
  useDropConversation,
  useTouchConversation,
} from './chat-client'
import { SidebarCredits } from './credits-meter'

type ChatSidebarProps = {
  viewer: ShellViewer
  activeId: string
  onSelect: (id: string) => void
  onNewChat: () => void
}

type Group = 'today' | 'yesterday' | 'week' | 'month' | 'earlier'

const DAY = 24 * 60 * 60 * 1000

function groupOf(iso: string, now: Date): Group {
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const at = new Date(iso).getTime()
  if (at >= startOfToday.getTime()) return 'today'
  if (at >= startOfToday.getTime() - DAY) return 'yesterday'
  if (at >= startOfToday.getTime() - 7 * DAY) return 'week'
  if (at >= startOfToday.getTime() - 30 * DAY) return 'month'
  return 'earlier'
}

/** Conversations by how long ago they were last touched, as the list arrives. */
export function groupConversations(
  items: readonly ConversationSummary[],
  now = new Date()
) {
  const groups: { group: Group; items: ConversationSummary[] }[] = []
  for (const item of items) {
    const group = groupOf(item.lastMessageAt, now)
    const last = groups.at(-1)
    if (last?.group === group) last.items.push(item)
    else groups.push({ group, items: [item] })
  }
  return groups
}

const navLink =
  'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg focus-visible:ring-lake-ring rounded-lake-control flex items-center gap-2.5 px-2.5 py-2 text-sm transition-colors duration-150 outline-none focus-visible:ring-2'

function ChatSidebar({
  viewer,
  activeId,
  onSelect,
  onNewChat,
}: ChatSidebarProps) {
  const { t } = useTranslation(undefined, 'chat')
  const conversations = useConversations()
  const credits = useCredits()
  const touch = useTouchConversation()
  const drop = useDropConversation()
  const [renaming, setRenaming] = useState<ConversationSummary | null>(null)
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null)
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const items = useMemo(
    () => conversations.data?.pages.flatMap((page) => page.items) ?? [],
    [conversations.data]
  )
  const groups = useMemo(() => groupConversations(items), [items])

  const rename = async () => {
    if (!renaming) return
    const next = title.trim()
    if (!next || next.length > MAX_TITLE_LENGTH) return
    setSaving(true)
    try {
      await chatFetch(`/api/v3/chat/conversations/${renaming.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: next }),
      })
      touch({
        id: renaming.id,
        title: next,
        lastMessageAt: renaming.lastMessageAt,
      })
      setRenaming(null)
    } catch {
      toast.error(t('thread.failed'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    await chatFetch(`/api/v3/chat/conversations/${deleting.id}`, {
      method: 'DELETE',
    })
    drop(deleting.id)
    toast.success(t('sidebar.deleted'))
    if (deleting.id === activeId) onNewChat()
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 px-3 py-4">
      <div className="flex items-center justify-between px-1.5">
        <Brand href="/" />
      </div>
      <button
        type="button"
        onClick={onNewChat}
        className="border-lake-line-strong text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring rounded-lake-control flex h-10 items-center gap-2.5 border px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-2"
      >
        <SquarePen className="size-4" aria-hidden="true" />
        {t('sidebar.newChat')}
        <Kbd className="ml-auto hidden lg:inline-flex">⌘K</Kbd>
      </button>
      <nav aria-label={t('sidebar.library')} className="flex flex-col gap-0.5">
        <Link href={dashHref(viewer.slug, 'home')} className={navLink}>
          <BookOpen className="size-4" aria-hidden="true" />
          {t('sidebar.library')}
        </Link>
        <Link href={dashHref(viewer.slug, 'square')} className={navLink}>
          <Compass className="size-4" aria-hidden="true" />
          {t('sidebar.discover')}
        </Link>
      </nav>
      <nav
        aria-label={t('sidebar.label')}
        className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1"
      >
        {conversations.isPending ? (
          <ul className="flex flex-col gap-2 px-2.5 pt-2" aria-hidden="true">
            {[70, 90, 55, 80].map((width) => (
              <li
                key={width}
                className="bg-lake-surface-muted motion-shimmer h-4 rounded"
                style={{ width: `${width}%` }}
              />
            ))}
          </ul>
        ) : conversations.isError ? (
          <p className="text-lake-fg-subtle px-2.5 text-xs">
            {t('sidebar.failed')}
          </p>
        ) : items.length === 0 ? (
          <p className="text-lake-fg-subtle px-2.5 text-xs">
            {t('sidebar.empty')}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map(({ group, items: groupItems }) => (
              <section
                key={`${group}-${groupItems[0].id}`}
                className="flex flex-col gap-0.5"
              >
                <h2 className="type-eyebrow text-lake-fg-subtle px-2.5 pb-1">
                  {t(`sidebar.${group}`)}
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {groupItems.map((item) => {
                    const label = item.title || t('sidebar.untitled')
                    const active = item.id === activeId
                    return (
                      <li key={item.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => onSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'rounded-lake-control focus-visible:ring-lake-ring block w-full truncate py-2 pr-9 pl-2.5 text-left text-sm transition-colors duration-150 outline-none focus-visible:ring-2',
                            active
                              ? 'bg-lake-surface-muted text-lake-fg'
                              : 'text-lake-fg-muted hover:bg-lake-surface-muted hover:text-lake-fg',
                            !item.title && 'italic'
                          )}
                        >
                          {label}
                        </button>
                        <Menu
                          placement="bottom-end"
                          label={t('sidebar.options', { title: label })}
                          trigger={
                            <button
                              type="button"
                              aria-label={t('sidebar.options', {
                                title: label,
                              })}
                              className="text-lake-fg-subtle hover:text-lake-fg focus-visible:ring-lake-ring absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md opacity-0 transition-opacity duration-150 outline-none group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 data-[state=open]:opacity-100 max-md:opacity-100"
                            >
                              <Ellipsis className="size-4" aria-hidden="true" />
                            </button>
                          }
                          items={[
                            {
                              key: 'rename',
                              label: t('sidebar.rename'),
                              icon: <PencilLine className="size-4" />,
                              onSelect: () => {
                                setTitle(item.title ?? '')
                                setRenaming(item)
                              },
                            },
                            {
                              key: 'delete',
                              label: t('sidebar.delete'),
                              tone: 'danger',
                              icon: <Trash2 className="size-4" />,
                              onSelect: () => setDeleting(item),
                            },
                          ]}
                        />
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
            {conversations.hasNextPage ? (
              <button
                type="button"
                onClick={() => void conversations.fetchNextPage()}
                disabled={conversations.isFetchingNextPage}
                className="text-lake-fg-muted hover:text-lake-fg focus-visible:ring-lake-ring self-start rounded px-2.5 text-xs outline-none hover:underline focus-visible:ring-2"
              >
                {t('sidebar.loadMore')}
              </button>
            ) : null}
          </div>
        )}
      </nav>
      <div className="flex flex-col gap-3">
        <SidebarCredits balance={credits.data} slug={viewer.slug} />
        <div className="flex items-center gap-2.5 px-1">
          <UserMenu viewer={viewer} />
          <span className="text-lake-fg min-w-0 truncate text-sm font-medium">
            {viewer.name}
          </span>
        </div>
      </div>

      <Modal
        isOpen={!!renaming}
        onClose={() => setRenaming(null)}
        size="sm"
        title={t('sidebar.renameTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRenaming(null)}>
              {t('sidebar.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={saving}
              disabled={!title.trim() || title.trim().length > MAX_TITLE_LENGTH}
              onClick={() => void rename()}
            >
              {t('sidebar.save')}
            </Button>
          </div>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void rename()
          }}
        >
          <InputField
            label={t('sidebar.renameLabel')}
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            onChange={(event) => setTitle(event.target.value)}
          />
        </form>
      </Modal>
      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        tone="danger"
        closeOnConfirm
        title={t('sidebar.deleteTitle')}
        description={t('sidebar.deleteBody', {
          title: deleting?.title || t('sidebar.untitled'),
        })}
        confirmLabel={t('sidebar.delete')}
        cancelLabel={t('sidebar.cancel')}
      />
    </div>
  )
}

export default ChatSidebar
