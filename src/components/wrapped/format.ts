/** Locale-aware labels for the story. Dates are plain calendar days. */
export type WrappedFormat = {
  number: (value: number) => string
  /** A share of the whole, 0 to 1. */
  percent: (ratio: number) => string
  rating: (value: number) => string
  monthLong: (index: number) => string
  monthNarrow: (index: number) => string
  /** Monday is 0. */
  weekdayLong: (index: number) => string
  weekdayShort: (index: number) => string
  /** `YYYY-MM-DD` to "Jan 5". */
  day: (key: string) => string
}

export function wrappedFormat(lang: string): WrappedFormat {
  const number = new Intl.NumberFormat(lang)
  const percent = new Intl.NumberFormat(lang, {
    style: 'percent',
    maximumFractionDigits: 0,
  })
  const rating = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const date = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' })
  const monthLong = date({ month: 'long' })
  const monthNarrow = date({ month: 'narrow' })
  const weekdayLong = date({ weekday: 'long' })
  const weekdayShort = date({ weekday: 'short' })
  const day = date({ month: 'short', day: 'numeric' })
  const month = (index: number) => new Date(Date.UTC(2024, index, 1))
  // 1 January 2024 was a Monday.
  const weekday = (index: number) => new Date(Date.UTC(2024, 0, 1 + index))
  return {
    number: (value) => number.format(value),
    percent: (ratio) => percent.format(ratio),
    rating: (value) => rating.format(value),
    monthLong: (index) => monthLong.format(month(index)),
    monthNarrow: (index) => monthNarrow.format(month(index)),
    weekdayLong: (index) => weekdayLong.format(weekday(index)),
    weekdayShort: (index) => weekdayShort.format(weekday(index)),
    day: (key) => day.format(new Date(`${key}T00:00:00Z`)),
  }
}

/** The index of the largest value, the first one on a tie. */
export function peakIndex(values: readonly number[]) {
  let peak = 0
  for (let i = 1; i < values.length; i++) if (values[i] > values[peak]) peak = i
  return peak
}
