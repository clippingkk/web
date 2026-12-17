'use client'

import Menu from '@annatarhe/lake-ui/menu'
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  Quote,
  Sparkles,
  Square,
  X,
} from 'lucide-react'
import type React from 'react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import { preloadMarkdown } from '@/components/markdown/markdown'
import { useTranslation } from '@/i18n/client'
import {
  type ChatModelChoice,
  CHAT_MODELS,
  type ChatRef,
  MAX_TEXT_LENGTH,
} from '@/lib/ai/chat'
import { cn } from '@/lib/utils'

/** A highlight or book the next question is about, shown as a chip. */
export type ComposerRef = {
  key: string
  kind: ChatRef['kind']
  label: string
  ref: ChatRef
}

type ChatComposerProps = {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  onStop?: () => void
  /** An answer is being written: the send button becomes Stop. */
  busy?: boolean
  /** Nothing can be sent (out of credits); typing still works. */
  disabled?: boolean
  placeholder: string
  model: ChatModelChoice
  onModelChange: (model: ChatModelChoice) => void
  refs?: readonly ComposerRef[]
  onRemoveRef?: (key: string) => void
  /** Right of the model button: the credits meter. */
  status?: React.ReactNode
  /** Above the text: why sending is not possible. */
  notice?: React.ReactNode
  variant?: 'hero' | 'dock'
  /** Puts the caret in the box when it first appears. */
  focusOnMount?: boolean
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>
}

const MAX_HEIGHT = 240

const NO_REFS: ComposerRef[] = []

function ChatComposer({
  value,
  onValueChange,
  onSubmit,
  onStop,
  busy = false,
  disabled = false,
  placeholder,
  model,
  onModelChange,
  refs = NO_REFS,
  onRemoveRef,
  status,
  notice,
  variant = 'dock',
  focusOnMount,
  textareaRef,
}: ChatComposerProps) {
  const { t } = useTranslation(undefined, 'chat')
  const id = useId()
  const ownRef = useRef<HTMLTextAreaElement>(null)
  const ref = textareaRef ?? ownRef
  const [menuOpen, setMenuOpen] = useState(false)
  const tooLong = value.length > MAX_TEXT_LENGTH
  const canSend = !busy && !disabled && !tooLong && value.trim().length > 0

  // Grows with the text up to MAX_HEIGHT, then scrolls.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }, [value, ref])

  useEffect(() => {
    if (focusOnMount) ref.current?.focus({ preventScroll: true })
  }, [focusOnMount, ref])

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // An IME is still composing (Chinese, Japanese, Korean): Enter picks a word.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (canSend) onSubmit()
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (canSend) onSubmit()
      }}
      className={cn(
        'border-lake-line-strong bg-lake-surface-raised flex flex-col gap-2.5 border transition-[border-color,box-shadow] duration-200 ease-[var(--ck-ease-soft)] focus-within:border-lake-accent-text/60',
        variant === 'hero'
          ? 'shadow-lake-overlay rounded-2xl px-4 pt-4 pb-3 @page-sm:px-5 @page-sm:pt-5'
          : 'shadow-lake-card rounded-2xl px-3.5 pt-3 pb-2.5'
      )}
    >
      {notice}
      {refs.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {refs.map((r) => {
            const Icon = r.kind === 'book' ? BookOpen : Quote
            return (
              <li
                key={r.key}
                className="motion-pop bg-lake-accent-soft text-lake-accent-text rounded-lake-control inline-flex h-7 max-w-full items-center gap-1.5 pr-1 pl-2.5 text-xs"
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{r.label}</span>
                {onRemoveRef ? (
                  <button
                    type="button"
                    onClick={() => onRemoveRef(r.key)}
                    aria-label={t('composer.removeRef', { label: r.label })}
                    className="hover:bg-lake-accent-text/15 focus-visible:ring-lake-ring grid size-5 place-items-center rounded outline-none focus-visible:ring-2"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      <label htmlFor={id} className="sr-only">
        {t('composer.label')}
      </label>
      <textarea
        id={id}
        ref={ref}
        rows={variant === 'hero' ? 2 : 1}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={preloadMarkdown}
        placeholder={placeholder}
        aria-invalid={tooLong || undefined}
        aria-describedby={tooLong ? `${id}-error` : undefined}
        className={cn(
          'text-lake-fg placeholder:text-lake-fg-subtle w-full resize-none border-0 bg-transparent p-0 outline-none focus:ring-0',
          variant === 'hero'
            ? 'min-h-14 text-base leading-relaxed @page-sm:text-lg'
            : 'min-h-6 text-base leading-normal'
        )}
      />
      {tooLong ? (
        <p id={`${id}-error`} className="text-lake-danger text-xs">
          {t('composer.tooLong', { count: MAX_TEXT_LENGTH })}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Menu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            placement="top-start"
            label={t('composer.model', {
              model: t(`composer.models.${model}`),
            })}
            trigger={
              <button
                type="button"
                aria-label={t('composer.model', {
                  model: t(`composer.models.${model}`),
                })}
                className="border-lake-line-strong bg-lake-surface-muted text-lake-fg hover:bg-lake-surface focus-visible:ring-lake-ring inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                <Sparkles
                  className="text-lake-accent-text size-3.5"
                  aria-hidden="true"
                />
                {t(`composer.models.${model}`)}
                <ChevronDown
                  className="text-lake-fg-subtle size-3.5"
                  aria-hidden="true"
                />
              </button>
            }
            items={[
              ...CHAT_MODELS.map((choice) => ({
                type: 'radio' as const,
                key: choice,
                checked: choice === model,
                onSelect: () => onModelChange(choice),
                label: (
                  <span className="flex flex-col gap-0.5 py-0.5">
                    <span className="font-medium">
                      {t(`composer.models.${choice}`)}
                    </span>
                    <span className="text-lake-fg-muted text-xs">
                      {t(`composer.models.${choice}Hint`)}
                    </span>
                  </span>
                ),
              })),
              { type: 'separator' as const, key: 'sep' },
              {
                type: 'label' as const,
                key: 'more',
                label: t('composer.moreModels'),
              },
            ]}
          />
          {variant === 'hero' ? (
            <span className="text-lake-fg-subtle @page-sm:inline hidden text-xs">
              {t('composer.hint')}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          {status}
          {busy && onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={t('composer.stop')}
              className="bg-lake-fg text-lake-canvas focus-visible:ring-lake-ring grid size-9 place-items-center rounded-full transition-opacity duration-150 outline-none hover:opacity-85 focus-visible:ring-2"
            >
              <Square className="size-3.5 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label={t('composer.send')}
              className="bg-lake-accent text-lake-accent-fg focus-visible:ring-lake-ring disabled:bg-lake-surface-muted disabled:text-lake-fg-subtle hover:bg-lake-accent-hover grid size-9 place-items-center rounded-full transition-colors duration-150 outline-none focus-visible:ring-2 disabled:cursor-not-allowed"
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

export default ChatComposer
