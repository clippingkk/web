# Icons and the logo

ClippingKK draws its own icons for the things it is about (highlights, books, notes, asking) and
keeps Lucide for the plain signs everyone knows (arrows, chevrons, close, check, plus, more). Both
sit on a 24 grid with a 2px round stroke, so they can stand side by side.

## The icons

`src/components/icons/index.tsx` has the 24 of them. Each is a stroke drawing in `currentColor` over
one highlighter band, the shape under the K in the logo. The band is hidden at rest.

```tsx
import { LibraryIcon } from '@/components/icons'

<Link href={…}>
  <LibraryIcon className="size-4" />
  {t('library')}
</Link>
```

- An icon is `aria-hidden` unless it gets an `aria-label`. The control around it carries the name.
- Pass `IconComponent` where a prop takes an icon; it accepts ours and Lucide's.
- `CopyIcon done`, `LockIcon open`, `SendIcon busy` and `MenuFoldIcon shut` have a second state and
  move between the two. Change the prop instead of swapping icons.

### Motion

All of it is in `src/styles/icons.css`, and an icon never listens to anything itself. It answers to
the closest `a`, `button`, menu item, option or tab, or an element with `data-icon-trigger`:

| When                                                  | What happens                                          |
| ----------------------------------------------------- | ----------------------------------------------------- |
| Hover (with a real pointer) or keyboard focus         | the band sweeps in from the left, and one part moves  |
| Press                                                 | the same, which is what a finger gets                 |
| `aria-current`, `aria-selected`, `aria-pressed` is on | the band stays                                        |
| It ends                                               | the band lifts off to the right                       |
| On the solid accent (`bg-lake-accent`)                | no band, only the moving part                         |

In the dark theme the band is a dark ochre, so the light strokes stay readable over it.

### Adding one

1. Draw it on the 24 grid with 2px round strokes, 2 units clear of the edge.
2. Add the component to `index.tsx` on top of `IconSvg`, with a kebab-case `name`.
3. Give the one part that moves a class, and its movement a rule in `icons.css`.
4. Check it in both themes, at 16px, and with reduced motion on.

## The logo

The K never changes. The band under it says what is going on.

- `LogoMark` (`src/components/shell/logo-mark.tsx`) is the logo everywhere. In a link or a button,
  hover draws the band again. `state="working"` runs it while something is on its way,
  `state="done"` draws it once, and `progress` (0 to 1) makes it as long as the work done.
- `LiveLogo` (`src/components/shell/live-logo.tsx`) is the large one on `/about`. Its band leans
  toward the pointer, and dragging across it draws the band by hand. It runs frames only while
  something moves.
- `Thinking` (`src/components/ai-chat/thinking.tsx`) is the working logo with a line of text, shown
  in the chat until the answer starts.

The logo is decoration: always put the words beside it (an `<output>`, or a visually hidden `<progress>`
with a label), and keep a percentage in text.

## Reduced motion

With `prefers-reduced-motion` nothing sweeps, loops or leans. The states still show: a hovered or
selected icon has its band, a finished copy its tick, and an import its length.
