'use client'

import Badge from '@annatarhe/lake-ui/badge'
import Button from '@annatarhe/lake-ui/button'
import Modal from '@annatarhe/lake-ui/modal'
import SegmentedControl from '@annatarhe/lake-ui/segmented-control'
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Download,
  ImageIcon,
  Link2,
  Lock,
  Search,
  Sparkles,
  Users,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useId, useState } from 'react'
import { toast } from 'react-hot-toast'

import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useTranslation } from '@/i18n/client'
import type { ChatClipping, ShareCardStyle } from '@/lib/ai/chat-tools'
import { cn } from '@/lib/utils'

import {
  copyShareCard,
  downloadShareCard,
  longDate,
  shareCardSrc,
} from './cards/card-utils'
import { clippingRef, useChatActions } from './chat-actions'
import { localPath } from './chat-client'

type ClippingDetailProps = {
  clipping: ChatClipping | null
  view: 'detail' | 'share'
  onViewChange: (view: 'detail' | 'share') => void
  onClose: () => void
}

const STYLES: ShareCardStyle[] = ['paper', 'ink', 'marker']
const NOTE_MAX = 140

function quoteSnippet(content: string) {
  const trimmed = content.trim()
  return trimmed.length > 80 ? `${trimmed.slice(0, 79)}…` : trimmed
}

/**
 * A highlight opened from an answer: the passage, where it is from, and what
 * to do with it — share it as a card, copy it, or ask about it.
 */
function ClippingDetail({
  clipping,
  view,
  onViewChange,
  onClose,
}: ClippingDetailProps) {
  const { t } = useTranslation(undefined, 'chat')
  return (
    <Modal
      isOpen={!!clipping}
      onClose={onClose}
      size="lg"
      title={view === 'share' ? t('share.title') : t('detail.title')}
    >
      {clipping ? (
        view === 'share' ? (
          <ShareEditor
            clipping={clipping}
            onBack={() => onViewChange('detail')}
          />
        ) : (
          <DetailBody
            clipping={clipping}
            onShare={() => onViewChange('share')}
            onClose={onClose}
          />
        )
      ) : null}
    </Modal>
  )
}

const actionButton =
  'border-lake-line text-lake-fg hover:bg-lake-surface-muted focus-visible:ring-lake-ring rounded-lake-control inline-flex h-9 items-center gap-2 border px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 disabled:opacity-50'

function DetailBody({
  clipping,
  onShare,
  onClose,
}: {
  clipping: ChatClipping
  onShare: () => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation(undefined, 'chat')
  const { ask, attach, canAsk } = useChatActions()
  const page = localPath(clipping.url) as Route
  const ref = clippingRef(clipping)

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(done)
    } catch {
      toast.error(t('thread.failed'))
    }
  }

  const askNow = (text: string) => {
    ask(text, ref)
    onClose()
  }

  return (
    <div className="flex flex-col gap-6">
      <figure className="flex flex-col gap-4">
        <blockquote className="font-reading text-lake-fg type-quote-lg text-pretty whitespace-pre-line">
          {clipping.content}
        </blockquote>
        <figcaption className="text-lake-fg-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-lake-fg font-medium">
            {clipping.book.title}
          </span>
          {clipping.book.author ? <span>{clipping.book.author}</span> : null}
          {clipping.pageAt ? (
            <span>{t('detail.page', { page: clipping.pageAt })}</span>
          ) : null}
          {clipping.createdAt ? (
            <span>{longDate(clipping.createdAt, i18n.language)}</span>
          ) : null}
          {!clipping.visible ? (
            <Badge tone="neutral" size="sm" icon={<Lock className="size-3" />}>
              {t('tools.private')}
            </Badge>
          ) : null}
        </figcaption>
        <p className="text-lake-fg-subtle text-xs">
          {t('detail.by', { name: clipping.owner.name })}
        </p>
      </figure>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onShare} className={actionButton}>
          <ImageIcon className="size-4" aria-hidden="true" />
          {t('detail.shareCard')}
        </button>
        <button
          type="button"
          onClick={() =>
            copy(
              new URL(page, window.location.origin).toString(),
              t('detail.linkCopied')
            )
          }
          className={actionButton}
        >
          <Link2 className="size-4" aria-hidden="true" />
          {t('detail.copyLink')}
        </button>
        <button
          type="button"
          onClick={() =>
            copy(
              `${clipping.content}\n— ${clipping.book.title}${clipping.book.author ? `, ${clipping.book.author}` : ''}`,
              t('detail.textCopied')
            )
          }
          className={actionButton}
        >
          <Copy className="size-4" aria-hidden="true" />
          {t('detail.copyText')}
        </button>
        <button
          type="button"
          disabled={!canAsk}
          onClick={() =>
            askNow(
              t('detail.findSimilarAsk', {
                quote: quoteSnippet(clipping.content),
              })
            )
          }
          className={actionButton}
        >
          <Search className="size-4" aria-hidden="true" />
          {t('detail.findSimilar')}
        </button>
        {clipping.book.doubanId ? (
          <button
            type="button"
            disabled={!canAsk}
            onClick={() =>
              askNow(t('detail.whoElseAsk', { title: clipping.book.title }))
            }
            className={actionButton}
          >
            <Users className="size-4" aria-hidden="true" />
            {t('detail.whoElse')}
          </button>
        ) : null}
        <Link href={page} className={actionButton} onClick={onClose}>
          <ArrowUpRight className="size-4" aria-hidden="true" />
          {t('detail.openPage')}
        </Link>
      </div>

      <section className="border-lake-line flex flex-col gap-3 border-t pt-5">
        <h3 className="text-lake-fg flex items-center gap-2 text-sm font-medium">
          <Sparkles
            className="text-lake-accent-text size-4"
            aria-hidden="true"
          />
          {t('detail.askAbout')}
        </h3>
        <div className="flex flex-wrap gap-2">
          {(['explain', 'connect', 'context'] as const).map((key) => (
            <button
              key={key}
              type="button"
              disabled={!canAsk}
              onClick={() => askNow(t(`detail.askPrompts.${key}`))}
              className="border-lake-line text-lake-fg-muted hover:border-lake-line-strong hover:text-lake-fg focus-visible:ring-lake-ring h-8 rounded-full border px-3.5 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2 disabled:opacity-50"
            >
              {t(`detail.askPrompts.${key}`)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              attach(ref)
              onClose()
            }}
            className="text-lake-accent-text hover:bg-lake-accent-soft focus-visible:ring-lake-ring h-8 rounded-full px-3.5 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2"
          >
            {t('composer.followUp')}
          </button>
        </div>
      </section>
    </div>
  )
}

function ShareEditor({
  clipping,
  onBack,
}: {
  clipping: ChatClipping
  onBack: () => void
}) {
  const { t } = useTranslation(undefined, 'chat')
  const noteId = useId()
  const [style, setStyle] = useState<ShareCardStyle>('paper')
  const [note, setNote] = useState('')
  const debouncedNote = useDebouncedValue(note, 400)
  const src = shareCardSrc(clipping.id, style, debouncedNote)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const loading = loadedSrc !== src

  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-start">
      <div
        className={cn(
          'rounded-lake-panel border-lake-line bg-lake-surface-muted relative mx-auto aspect-[4/5] w-full max-w-72 shrink-0 overflow-hidden border',
          loading && 'motion-shimmer'
        )}
      >
        <img
          src={src}
          alt={t('cards.shareCardAlt', { title: clipping.book.title })}
          onLoad={() => setLoadedSrc(src)}
          className={cn(
            'h-full w-full object-cover transition-opacity duration-300',
            loading ? 'opacity-60' : 'opacity-100'
          )}
        />
        {loading ? (
          <span className="text-lake-fg-muted bg-lake-surface/80 absolute right-2 bottom-2 rounded px-2 py-0.5 text-xs">
            {t('share.loading')}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span className="text-lake-fg text-sm font-medium">
            {t('share.style')}
          </span>
          <SegmentedControl
            aria-label={t('share.style')}
            value={style}
            onValueChange={setStyle}
            options={STYLES.map((value) => ({
              value,
              label: t(`share.styles.${value}`),
            }))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={noteId} className="text-lake-fg text-sm font-medium">
            {t('share.note')}
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('share.notePlaceholder')}
            className="border-lake-line-strong bg-lake-surface text-lake-fg placeholder:text-lake-fg-subtle focus:border-lake-accent-text rounded-lake-control resize-none border px-3 py-2 text-sm outline-none"
          />
          <span className="text-lake-fg-subtle flex justify-between text-xs">
            <span>{t('share.noteHint')}</span>
            <span>
              {note.length}/{NOTE_MAX}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            leadingIcon={<Download className="size-4" aria-hidden="true" />}
            onClick={async () => {
              setBusy(true)
              try {
                await downloadShareCard(src, clipping.id)
              } catch {
                toast.error(t('thread.failed'))
              } finally {
                setBusy(false)
              }
            }}
          >
            {t('share.download')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Copy className="size-4" aria-hidden="true" />}
            onClick={async () => {
              const copied = await copyShareCard(src)
              if (copied) toast.success(t('share.imageCopied'))
              else toast.error(t('share.copyFailed'))
            }}
          >
            {t('share.copyImage')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leadingIcon={<ArrowLeft className="size-4" aria-hidden="true" />}
            onClick={onBack}
          >
            {t('detail.title')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ClippingDetail
