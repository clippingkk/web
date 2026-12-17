import { toHtmlLang } from '@/lib/theme'

type DateStyle = 'short' | 'medium' | 'long'

const formatters = new Map<string, Intl.DateTimeFormat>()

/**
 * Formats a date the same way on the server and in the browser: the locale
 * comes from the UI language and the time zone is pinned to UTC, so the
 * rendered text never causes a hydration mismatch.
 */
export function formatDate(
  value: string | number | Date | null | undefined,
  language?: string | null,
  style: DateStyle = 'medium',
  /** A zone both sides agree on, such as the reader's `ck-tz`; UTC otherwise. */
  timeZone = 'UTC'
): string {
  if (value === null || value === undefined || value === '') return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const locale = toHtmlLang(language)
  const key = `${locale}:${style}:${timeZone}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      dateStyle: style,
      timeZone,
    })
    formatters.set(key, formatter)
  }
  return formatter.format(date)
}

/** Date and time, in UTC and labelled so: the server can't know the reader's zone. */
export function formatDateTime(
  value: string | number | Date | null | undefined,
  language?: string | null
): string {
  if (value === null || value === undefined || value === '') return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const locale = toHtmlLang(language)
  const key = `${locale}:datetime`
  let formatter = formatters.get(key)
  if (!formatter) {
    // `dateStyle` can't be combined with `timeZoneName`, so list the parts.
    formatter = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'UTC',
      timeZoneName: 'short',
    })
    formatters.set(key, formatter)
  }
  return formatter.format(date)
}

export function toIsoString(value: string | number | Date | null | undefined) {
  if (value === null || value === undefined || value === '') return undefined
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}
