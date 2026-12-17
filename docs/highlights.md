# Highlights page

`/dash/[userid]/highlights` lists every highlight of one reader. The menu's Highlights › All
highlights (and the rail's highlighter) opens it; the profile shows only the six newest with a
link here.

## Who sees what

- The owner sees every highlight, Only me included, and their Kindle notes (`reader_notes`
  attached to the highlight). The visibility and "With a note" filters are theirs alone.
- Anyone else, signed out included, sees public highlights only and never a note.
  `clippingVisibleTo(viewerId)` decides, as it does for the rest of the app.

## Data

`src/server/highlights/list.ts` has three reads, all scoped to `created_by = owner`:

- `listHighlights`: one page (offset paging, at most 100) with the total that match. Filters are
  `book` (a Douban id), `visibility` (`all|public|private`), `withNote`, `q` (PGroonga through
  `clippingMatches`, never `ILIKE`) and `sort` (`newest|oldest|book`; `book` puts the book with the
  most matching highlights first). Notes, comment counts and reactions for the page come in three
  batched queries.
- `highlightBooks`: matched books with their highlight counts, for the book filter.
- `highlightStats`: the metric cards. This month and this year begin in the reader's time zone
  (the `ck-tz` cookie, UTC without it).

The page calls them directly for the first render; the browser pages and refilters through
`GET /api/v3/highlights?uid=&offset=&limit=` with the same query parameters as the page's URL
(`q`, `book`, `vis`, `notes=1`, `sort`; `view=list` is the page's own). `src/lib/highlights.ts`
parses and writes those parameters and groups a page into months (in the reader's time zone) or
books. It is pure and tested.

## UI

`src/components/highlights/`: `HighlightsBrowser` (toolbar, chips, groups, infinite scroll; the
filters live in the URL through `history.replaceState`). Each highlight is the app's one
`HighlightCard` (`src/components/clipping/highlight-card.tsx`, shared with the book page and the
chat's highlight dialog: quote, Kindle note, location, date, source, visibility for the owner,
reactions, comments), with `HighlightBookButton` as its `aside`: the book's cover on the right,
and tapping it narrows the page to that book. Share opens the existing poster (`preview3`).

Not yet: favourites and the AI-note chip on the card have no data behind them, and Ask from a
card waits for a way to send a question to the chat from the panel.
