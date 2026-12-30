'use client'

import Button from '@annatarhe/lake-ui/button'
import { ArrowRight, BookmarkCheck } from 'lucide-react'
import Link from 'next/link'
import type React from 'react'
import { useRef, useState, useSyncExternalStore } from 'react'

import { AskIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/client'
import type { ChatModelChoice } from '@/lib/ai/chat'
import { authHref } from '@/lib/auth-href'

import { readPendingAsk, savePendingAsk } from './chat-client'
import ChatComposer from './chat-composer'
import type { ShowcaseItem } from './showcase-data'
import ShowcaseStrip from './showcase-strip'
import { useRotatingPlaceholder } from './use-rotating-placeholder'

const SUGGESTIONS = ['solitude', 'year', 'readers', 'share'] as const

/** Where a signed-out question goes: sign in, then back to `/` to send it. */
const SIGN_IN_TO_ASK = authHref('/?ask=1')

/** Tabs and this page hear about a question saved on this device. */
const savedListeners = new Set<() => void>()

function subscribeSaved(onChange: () => void) {
  savedListeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    savedListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function notifySaved() {
  for (const listener of savedListeners) listener()
}

function savedText() {
  return readPendingAsk()?.text ?? null
}

type GuestHomeProps = {
  stacks: ShowcaseItem[][]
}

/**
 * `/` for someone signed out: the composer first. A question asked here waits
 * on this device (docs/ai-chat.md, "Signed-out questions") and sends itself
 * once the reader has signed in.
 */
function GuestHome({ stacks }: GuestHomeProps) {
  const { t } = useTranslation(undefined, 'chat')
  const saved = useSyncExternalStore(subscribeSaved, savedText, () => null)
  // What the reader typed here; until they type, a question saved on an
  // earlier visit fills the box.
  const [draft, setDraft] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [model, setModel] = useState<ChatModelChoice>('auto')
  const value = draft ?? saved ?? ''
  const pending = !editing && saved !== null && value.trim() === saved.trim()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const placeholder = useRotatingPlaceholder(value.length === 0 && !pending)

  const submit = () => {
    const text = value.trim()
    if (!text) return
    savePendingAsk(text, model)
    notifySaved()
    setDraft(text)
    setEditing(false)
  }

  const ask = (question: string) => {
    setDraft(question)
    setEditing(true)
    textareaRef.current?.focus()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="@page-md:gap-24 flex flex-col gap-16">
      <section className="@page-md:pt-14 mx-auto flex w-full max-w-3xl flex-col items-center gap-6 pt-6 text-center">
        <p
          className="motion-rise text-lake-fg-muted border-lake-line inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs"
          style={{ '--i': 0 } as React.CSSProperties}
        >
          <AskIcon
            className="text-lake-accent-text size-3.5"
            aria-hidden="true"
          />
          {t('hero.eyebrow')}
        </p>
        <h1
          className="motion-rise type-display font-reading text-lake-fg text-balance"
          style={{ '--i': 1 } as React.CSSProperties}
        >
          {t('hero.titleStart')}{' '}
          <span
            className="marker-sweep"
            style={{ '--i': 6 } as React.CSSProperties}
          >
            {t('hero.titleMark')}
          </span>
        </h1>
        <p
          className="motion-rise type-body text-lake-fg-muted max-w-xl text-pretty"
          style={{ '--i': 2 } as React.CSSProperties}
        >
          {t('hero.lede')}
        </p>
        <div
          className="motion-rise flex w-full flex-col gap-4 pt-4 text-left"
          style={{ '--i': 3 } as React.CSSProperties}
        >
          <ChatComposer
            variant="hero"
            value={value}
            onValueChange={(next) => {
              setDraft(next)
              setEditing(true)
            }}
            onSubmit={submit}
            placeholder={placeholder}
            model={model}
            onModelChange={setModel}
            textareaRef={textareaRef}
          />
          {pending ? (
            <output className="motion-rise rounded-lake-panel border-lake-line bg-lake-surface @page-sm:flex-row @page-sm:items-center @page-sm:justify-between flex flex-col gap-4 border p-4">
              <div className="flex flex-col gap-1">
                <p className="text-lake-fg flex items-center gap-2 text-sm font-medium">
                  <BookmarkCheck
                    className="text-lake-success size-4"
                    aria-hidden="true"
                  />
                  {t('pending.title')}
                </p>
                <p className="text-lake-fg-muted text-sm">
                  {t('pending.body')}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(true)
                    textareaRef.current?.focus()
                  }}
                >
                  {t('pending.edit')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  trailingIcon={
                    <ArrowRight className="size-4" aria-hidden="true" />
                  }
                  render={<Link href={SIGN_IN_TO_ASK} />}
                >
                  {t('pending.signIn')}
                </Button>
              </div>
            </output>
          ) : (
            <ul className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((key, i) => (
                <li
                  key={key}
                  className="motion-rise"
                  style={{ '--i': 4 + i } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={() => ask(t(`suggestions.${key}`))}
                    className="border-lake-line text-lake-fg-muted hover:border-lake-line-strong hover:text-lake-fg focus-visible:ring-lake-ring h-8 rounded-full border px-3.5 text-[0.8125rem] transition-colors duration-150 outline-none focus-visible:ring-2"
                  >
                    {t(`suggestions.${key}`)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <div className="motion-rise" style={{ '--i': 8 } as React.CSSProperties}>
        <ShowcaseStrip stacks={stacks} onPick={ask} />
      </div>
    </div>
  )
}

export default GuestHome
