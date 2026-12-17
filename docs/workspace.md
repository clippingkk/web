# The workspace

Signed in, `/` and every `/dash` page are one app in three columns:

```
┌──────────┬───────────────────────────┬──────────────────────┐
│ menu     │ chat                      │ panel                │
│ 208–380  │ at least 420px            │ 340–960px, or wide   │
│ or 56    │                           │ (the chat steps out) │
└──────────┴───────────────────────────┴──────────────────────┘
```

- **Menu** (`src/components/workspace/app-menu.tsx`): New chat (⌘K), Search (`/`), the library
  (the latest books, highlights, Discover, Import) and recent conversations. Settings is a second
  layer of the same menu: every settings page, and Admin for administrators. The foot of the menu
  is the reader: hovering shows a short account menu (profile, settings, theme, Gate account,
  sign out), pressing opens Settings; beside it the AI credits as a ring, with the balance, the
  refill date and Usage on hover or press. Credits appear nowhere else: a reply's credits sit
  behind the info icon next to Copy.
- **Chat** (`chat-pane.tsx`, `use-chat-session.ts`): the conversation, above every page, so
  opening a book or a setting never stops an answer.
- **Panel** (`workspace.tsx`): the page the URL names. `/` and `/chat/<id>` have none, so the chat
  stands alone.

## Pages are the panel

The workspace is the layout of the `(app)` route group (`src/app/(app)/layout.tsx`), so a link to
`/dash/[userid]/book/[bookid]` from the menu, a chat card or another page keeps the menu and the
chat mounted and shows the book in the panel. Every existing URL still works and opens in place:
there is no separate "artifact" route. A reader who isn't signed in sees the same pages in their
own shell (`AppShell` from `/dash/[userid]/layout.tsx`, `MarketingShell` for `/`).

## Conversation URLs

Every conversation has a client-made UUID and its own URL, `/chat/<id>` (`chatHref`,
`chatIdFromPath` in `src/lib/workspace.ts`). A new chat is `/`; the first question moves the URL to
`/chat/<id>` in place (`history.replaceState`, no navigation), so loading that URL later opens the
conversation again. New chat (⌘K) pushes `/`, picking a conversation in the menu pushes its URL,
and back and forward step through them. The route (`src/app/(app)/chat/[id]/page.tsx`) renders
nothing itself: the workspace reads the id from the path. Signed out, it sends the reader to sign
in and back. Old `/?c=<id>` links redirect to `/chat/<id>` in `src/proxy.ts`: `/` never renders its page while
signed in, so its page can't redirect.

Only the chat alone carries a conversation in the URL. With a page in the panel the URL is that
page's, and the open conversation waits in session storage (`ck:chat`) for a reload; closing the
panel goes back to `/chat/<id>`.

## Tabs

Each page opened in the panel gets a tab (`use-panel-tabs.ts`, rules in `src/lib/workspace.ts`):

- A tab's key is the page's path, except that every settings page shares one tab.
- Opening a page that has a tab brings it forward; at most 8 tabs, the oldest go first.
- A tab takes its name from the page's `<title>` without "· ClippingKK".
- Closing the showing tab moves to its neighbour, or to the chat alone.
- Tabs last for the browser tab's session (`ck:panel-tabs` in session storage).

The chat header's Panel button (⌘.) closes the panel or reopens the last tab. Reopening opens
the panel at once with a spinner and lets the page fill it when it arrives: the page is a
navigation (its server render, then its code), which used to hold the whole panel back.

## Sizes

Both dividers drag, and take the arrow keys when focused (Shift for bigger steps). A double click
on the menu's divider, or ⌘B, folds the menu to a rail of icons. The sizes are saved in the
`ck-workspace` cookie (`parseLayout` / `serializeLayout`), so the server renders the columns at
their size. Folding the menu and opening or closing the panel animate the column's width
(`--ck-column`, `.ws-column` in `src/styles/motion.css`) while the content inside keeps its final
width; closing waits for the panel to fold before the URL changes. On the rail each icon names
itself in a tooltip. Below `lg` the menu is a drawer, and a page in the panel takes the screen with a button
back to the chat.

## Laying out by the panel's width

A page in the panel can be 340px wide on a 1440px screen, so the viewport's `sm:`/`md:`/`lg:`/`xl:`
would lay it out for a screen it doesn't have. Pages, and the components they render, use the
container variants instead: `@page-sm:`, `@page-md:`, `@page-lg:` and `@page-xl:` (same steps,
40/48/64/80rem, defined in `src/styles/tailwind.css`), against the nearest `@container`: the
panel, the chat column, or the `<main>` of `AppShell` and `MarketingShell`. Use them for anything
inside a page; keep the viewport variants for the shells and for content in a portal (modals,
sheets, popovers), which no container encloses. `MasonryGrid` counts its columns from its own
width for the same reason.
