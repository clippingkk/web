# Wrapped

Wrapped is a reader's year told as a short story: nine full-screen pages that play one after
another, at `/report/wrapped/{year}`. It complements the yearly report (`/report/yearly`), which
lists every book and passage; the report's header links to it.

## URL

| URL                                | Shows                                                         |
| ---------------------------------- | ------------------------------------------------------------- |
| `/report/wrapped/2026`             | The signed-in reader's year (sign-in required)                |
| `/report/wrapped/2026?uid=123`     | Reader 123's year; visitors see public highlights only        |

Build links with `wrappedHref(year, uid?)` (`src/lib/wrapped/href.ts`). `wrappedYear()` is the year
worth promoting: this year in December, otherwise last year. Years before 2000 or after
`wrappedYear()` are not found.

## Data

There is no GraphQL field. The page calls `loadWrapped` (`src/server/reports/wrapped.ts`) directly:
one query for the year's highlights (id, book, time, length), one for the count per year, and one
for the text of at most eight passages.

- **Visibility**: `clippingVisibleTo(viewerId)`, so a visitor's numbers count public highlights
  only. The cover says so (`wrapped.cover.publicOnly`), and the copy never says "your".
- **Time zone**: days, months, weekdays and streaks are counted in the reader's zone, read from the
  `ck-tz` cookie (`STORAGE_TZ_KEY`, validated by `safeTimeZone`, UTC when absent).
  `TimeZoneSync` sets the cookie from the browser and refreshes once. The iOS app sets it too.
- **Statistics**: `buildWrapped` (`src/lib/wrapped/stats.ts`) is pure: books ranked by highlights,
  active days, months, weekdays (Monday first), longest streak, busiest day, and the passages.
  Passages are 16–150 characters, one per book in turn, in an order that is stable for a reader.
- **Wenqu**: every book's metadata is fetched with `prefetchWenquBooks`. It gives the covers,
  authors, publisher, rating and page count on the book pages, and `buildShelf`
  (`src/lib/wrapped/shelf.ts`) turns it into the "behind the highlights" page: author of the year,
  pages on the shelf, average Douban rating, the span of publication years, and shared subjects.
  Books Wenqu does not know keep their Kindle title and are left out of those figures.

`toWrappedView` (`src/lib/wrapped/view.ts`) joins the three into the one object the client gets, and
`wrappedPages(view)` decides which pages a year has: a page with nothing to say is dropped (a year
with one book has no ranking; fewer than two Wenqu facts means no shelf page).

## Pages

cover → numbers → rhythm (months) → book of the year → most highlighted → shelf (Wenqu) → habits
(weekdays, streak, biggest day) → a passage → summary (a card to share as an image).

## Design and motion

`src/components/wrapped/` holds the player (`story.tsx`), the pages (`pages.tsx`) and their parts.
`src/styles/wrapped.css` holds everything visual:

- Four solid grounds from the reading-room palette: ink, paper, blue and marker (`.wr-ink`,
  `.wr-paper`, `.wr-blue`, `.wr-marker`). They are fixed colours rather than lake tokens on purpose:
  the story looks the same in light and dark theme, and in a shared image.
- Every page is drawn on a 390×844 design page and scaled as a whole. `--u` is one design pixel
  (`min(100cqw / 390, 100cqh / 844)`), and the `wr-text-N`, `wr-gap-N`, `wr-p-N`, `wr-size-N`…
  utilities are `calc(var(--u) * N)`. Use them, not `text-*` or `p-*`, inside a page; the same page
  then fits a phone, the desktop stage, the dimmed neighbours and the share image.
- The page turn is a slanted wipe (`wr-turn-next` / `wr-turn-prev`, 780ms) while the page underneath
  drifts back; content then rises in order (`rise(index)`), the highlighter band draws itself and
  bars grow from the baseline.
- The progress bar is the clock: its CSS animation ending turns the page, so pausing (hold, Space,
  the pause button, a hidden tab) is `animation-play-state`.
- With `prefers-reduced-motion`, pages cross-fade, nothing animates in, and nothing plays by itself.

Controls: tap the right two-thirds for next and the left third for previous, swipe, hold to pause;
←/→, Space and Esc on a keyboard. Close opens the full yearly report, or asks the iOS app to dismiss
its browser (see `docs/native-ios.md`).

## Translations

`wrapped.*` in `src/locales/{lang}/report.json`. Counted phrases pass the number twice: `count`
picks the plural form and `formatted` is the localised number.
