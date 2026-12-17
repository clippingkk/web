# SEO and social cards

Every page's `<head>` comes from three places.

1. **Root defaults** (`src/app/layout.tsx`): `metadataBase`, the title template
   (`%s · ClippingKK`), description, keywords, robots (index, large image
   previews), Open Graph and Twitter defaults, and the site's card.
2. **`pageMetadata()`** (`src/lib/metadata.ts`): every page's
   `generateMetadata` returns it. It writes an absolute title, a description cut
   near 160 characters, the canonical URL, `og:locale` from the reader's
   language cookie (with the other languages as `og:locale:alternate`), the
   Open Graph type with its fields (`article:*`, `book:*`, `profile:username`),
   an Atom feed link, `noindex` for private pages, and a `summary_large_image`
   Twitter card that Next fills from Open Graph.
3. **Social images**: `opengraph-image.tsx` files next to the pages.

## Social images

| Route                                                             | Card                                                                                   |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/opengraph-image`                                                | The site: logo, tagline in English and Chinese. Any page without its own card uses it. |
| `/dash/[userid]/clippings/[clippingid]`                           | The passage, its book (cover, title, author) and the reader.                           |
| `/dash/[userid]/book/[bookid]`                                    | The cover, the book, one of the reader's passages from it and their count.             |
| `/dash/[userid]/profile` (re-exported by `home` and `highlights`) | The reader, their public highlight and book counts and a recent passage.               |

- Cards are 1200×630, drawn by satori (`next/og`) from `src/components/og/`:
  inline styles only, `display: flex` on anything with more than one child,
  the reading room's paper colours (`og-kit.tsx`). `og-render.test.tsx` draws
  each one with the real font.
- Data comes from `src/server/og/data.ts`, which reads the database directly
  and only ever public rows (visible highlights by active readers), never the
  viewer's GraphQL context: a card is cached publicly (`s-maxage` a day,
  `src/server/og/render.tsx`), so it must look the same to the owner and to a
  crawler. Anything private, deleted or missing draws the site's card.
- Words on a card follow the language of the content (`contentLanguage` in
  `src/lib/seo.ts`), not the request: crawlers send no language cookie. They
  live under `og` in `src/locales/*/common.json`.
- LXGW WenKai (19 MB) is read once from `public/` (`src/server/og/assets.ts`),
  never fetched over the network per request. Covers and avatars are fetched
  with a 3 s timeout and drawn only when they are PNG, JPEG, GIF or SVG; the
  card draws a typographic cover or the reader's initial otherwise.
- A segment inside the `(app)` route group gets a hashed image URL
  (`opengraph-image-1nv94g`), so pages never point at another segment's card by
  path: put (or re-export) an `opengraph-image.tsx` in the segment and pass
  `image: 'file'` to `pageMetadata`. Next only reads a segment's file when the
  page's `openGraph` has no `images` key at all.

## Crawlers

- `/robots.txt` (`src/app/robots.ts`) allows everything but `/api/`, `/auth`,
  `/chat/`, `/payment/` and the reader's own account pages (settings, admin,
  upload, unchecked), which also say `noindex`.
- `/sitemap.xml` (`src/app/sitemap.ts`, `src/server/seo/sitemap.ts`) lists the
  marketing pages and, from the database, the busiest readers' profiles and
  highlights pages, their books and the newest public highlights, within one
  sitemap's 50,000 URLs. It is built at request time and cached for an hour; a
  database failure still serves the static pages.
- JSON-LD (`src/lib/structured-data.ts`, rendered by `components/seo/json-ld`):
  `WebSite` + `WebApplication` + `Organization` on `/` and `/about`, a
  `Quotation` on a public highlight, `WebPage` with a `Book` on a book page,
  and `ProfilePage` on a profile. `serializeJsonLd` escapes `<` so a highlight
  can't close the script tag.
