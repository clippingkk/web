import { type IconProps, IconSvg } from './icon-svg'

/*
 * ClippingKK's own icons, drawn by hand on a 24 grid with a 2px round stroke, so
 * they sit beside the Lucide icons that stay (arrows, chevrons, close). What
 * moves, and the highlighter band behind them, is in src/styles/icons.css; the
 * iOS app draws the same paths (docs/icons.md).
 */

/** The spark turns, the caret blinks. */
export function AskIcon(props: IconProps) {
  return (
    <IconSvg name="ask" {...props}>
      <g className="ck-a">
        <path d="M9 6.5v11M5.5 4H6.7A2.3 2.3 0 0 1 9 6.3 2.3 2.3 0 0 1 11.3 4h1.2M5.5 20H6.7A2.3 2.3 0 0 0 9 17.7 2.3 2.3 0 0 0 11.3 20h1.2" />
      </g>
      <path
        className="ck-b ck-fill"
        d="M17.6 5c.45 2.6 1.55 3.7 4.15 4.15-2.6.45-3.7 1.55-4.15 4.15-.45-2.6-1.55-3.7-4.15-4.15C16.05 8.7 17.15 7.6 17.6 5z"
      />
    </IconSvg>
  )
}

/** A book leans out of the row. */
export function LibraryIcon(props: IconProps) {
  return (
    <IconSvg name="library" {...props}>
      <path d="M3.5 5a1 1 0 0 1 1-1H7a1 1 0 0 1 1 1v15H4.5a1 1 0 0 1-1-1zM8 8h3.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H8" />
      <path
        className="ck-a"
        d="M15 6.7l2.4-.65a1 1 0 0 1 1.2.7l3 11.3a1 1 0 0 1-.7 1.2l-2.4.65a1 1 0 0 1-1.2-.7l-3-11.3a1 1 0 0 1 .7-1.2z"
      />
    </IconSvg>
  )
}

/** The pen crosses the line. */
export function HighlightsIcon(props: IconProps) {
  return (
    <IconSvg name="highlights" {...props}>
      <g className="ck-a">
        <path d="M9.3 10.7L16 4l4.5 4.5-6.7 6.7M9.3 10.7l4.5 4.5M9.3 10.7L7 15.2l2.3 2.3 4.5-2.3" />
      </g>
      <path className="ck-b" d="M3.5 21h13" pathLength="1" />
    </IconSvg>
  )
}

/** The needle swings round. */
export function DiscoverIcon(props: IconProps) {
  return (
    <IconSvg name="discover" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path className="ck-a" d="M15.7 8.3l-2.1 5.3-5.3 2.1 2.1-5.3z" />
    </IconSvg>
  )
}

/** The arrow drops into the book. */
export function ImportIcon(props: IconProps) {
  return (
    <IconSvg name="import" {...props}>
      <path d="M3.5 13v5.6c3.2-.9 6.1-.5 8.5 1.4 2.4-1.9 5.3-2.3 8.5-1.4V13" />
      <path className="ck-a" d="M12 3.5v10M8.3 9.8l3.7 3.7 3.7-3.7" />
    </IconSvg>
  )
}

/** The lens finds a line. */
export function SearchIcon(props: IconProps) {
  return (
    <IconSvg name="search" {...props}>
      <g className="ck-a">
        <circle cx="10.5" cy="10.5" r="7" />
        <path d="M20.5 20.5l-5-5" />
        <path className="ck-b" d="M7.7 10.5h5.6" pathLength="1" />
      </g>
    </IconSvg>
  )
}

/** The pen writes. */
export function NewChatIcon(props: IconProps) {
  return (
    <IconSvg name="new" {...props}>
      <path d="M12.5 4H6.3A2.3 2.3 0 0 0 4 6.3v11.4A2.3 2.3 0 0 0 6.3 20h11.4a2.3 2.3 0 0 0 2.3-2.3v-6.2" />
      <path
        className="ck-a"
        d="M17.9 3.6a1.77 1.77 0 0 1 2.5 2.5l-7.6 7.6-3.4.9.9-3.4z"
      />
    </IconSvg>
  )
}

/** A small nod. */
export function MeIcon(props: IconProps) {
  return (
    <IconSvg name="me" {...props}>
      <circle className="ck-a" cx="12" cy="8" r="4.3" />
      <path d="M4 20.5c.7-3.8 3.9-5.7 8-5.7s7.3 1.9 8 5.7" />
    </IconSvg>
  )
}

type CopyIconProps = IconProps & {
  /** Shows the check instead of the sheets. */
  done?: boolean
}

/** Two sheets part, then a check. */
export function CopyIcon({ done, ...rest }: CopyIconProps) {
  return (
    <IconSvg name="copy" on={done} {...rest}>
      <path
        className="ck-a"
        d="M5.8 15.5A2.3 2.3 0 0 1 3.5 13.2V5.8a2.3 2.3 0 0 1 2.3-2.3h7.4a2.3 2.3 0 0 1 2.3 2.3"
      />
      <g className="ck-b">
        <rect x="8.5" y="8.5" width="12" height="12" rx="2.3" />
        <path className="ck-c" d="M11.7 14.7l2 2 3.6-4" pathLength="1" />
      </g>
    </IconSvg>
  )
}

/** The page lifts off. */
export function ShareIcon(props: IconProps) {
  return (
    <IconSvg name="share" {...props}>
      <path d="M8 10H6.8a2.3 2.3 0 0 0-2.3 2.3v5.9a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3v-5.9a2.3 2.3 0 0 0-2.3-2.3H16" />
      <path className="ck-a" d="M12 15V4M8.3 7.7L12 4l3.7 3.7" />
    </IconSvg>
  )
}

type LockIconProps = IconProps & {
  /** Public: the shackle stands open. */
  open?: boolean
}

/** The shackle opens. */
export function LockIcon({ open, ...rest }: LockIconProps) {
  return (
    <IconSvg name="lock" on={open} {...rest}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.3" />
      <path className="ck-a" d="M8 10.5V7.7a4 4 0 0 1 8 0v2.8" />
      <path d="M12 14.5v2" />
    </IconSvg>
  )
}

/** Two lines are written. */
export function CommentIcon(props: IconProps) {
  return (
    <IconSvg name="comment" {...props}>
      <path d="M20.5 11.6c0 4.2-3.8 7.6-8.5 7.6-1.2 0-2.4-.2-3.4-.6L4 20l1.2-4c-1.1-1.2-1.7-2.7-1.7-4.4C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.6z" />
      <path className="ck-a" d="M8.3 10.2h7.4" pathLength="1" />
      <path className="ck-b" d="M8.3 13.6h4.2" pathLength="1" />
    </IconSvg>
  )
}

/** The note fills in. */
export function NoteIcon(props: IconProps) {
  return (
    <IconSvg name="note" {...props}>
      <path d="M13.8 3.5h-7a2.3 2.3 0 0 0-2.3 2.3v12.4a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3v-9z" />
      <path d="M13.8 3.5v5.7h5.7" />
      <path className="ck-a" d="M8.3 13h7.4" pathLength="1" />
      <path className="ck-b" d="M8.3 16.6h4.2" pathLength="1" />
    </IconSvg>
  )
}

/** The links tug. */
export function LinkIcon(props: IconProps) {
  return (
    <IconSvg name="link" {...props}>
      <path
        className="ck-a"
        d="M9.9 13.6a4.3 4.3 0 0 0 6.5.5l2.8-2.8a4.3 4.3 0 0 0-6.1-6.1l-1.6 1.6"
      />
      <path
        className="ck-b"
        d="M14.1 10.4a4.3 4.3 0 0 0-6.5-.5l-2.8 2.8a4.3 4.3 0 0 0 6.1 6.1l1.6-1.6"
      />
    </IconSvg>
  )
}

/** The lid lifts. */
export function DeleteIcon(props: IconProps) {
  return (
    <IconSvg name="delete" {...props}>
      <path d="M5.7 6.8l.8 11.6a2.2 2.2 0 0 0 2.2 2.1h6.6a2.2 2.2 0 0 0 2.2-2.1l.8-11.6M10 11.3v5M14 11.3v5" />
      <path
        className="ck-a"
        d="M3.5 6.8h17M8.8 6.8V5.3a1.8 1.8 0 0 1 1.8-1.8h2.8a1.8 1.8 0 0 1 1.8 1.8v1.5"
      />
    </IconSvg>
  )
}

type SendIconProps = IconProps & {
  /** Stop: the arrow has gone and the square is in. */
  busy?: boolean
}

/** Up and away, then a stop. */
export function SendIcon({ busy, ...rest }: SendIconProps) {
  return (
    <IconSvg name="send" on={busy} {...rest}>
      <path className="ck-a" d="M12 19.5v-15M5.8 10.7L12 4.5l6.2 6.2" />
      <rect
        className="ck-b ck-fill"
        x="6.5"
        y="6.5"
        width="11"
        height="11"
        rx="1.6"
      />
    </IconSvg>
  )
}

/** The question tilts. */
export function NeedsBookIcon(props: IconProps) {
  return (
    <IconSvg name="needs" {...props}>
      <path d="M5 18.3V6a2.5 2.5 0 0 1 2.5-2.5H19v17H7.2A2.2 2.2 0 0 1 5 18.3 2.2 2.2 0 0 1 7.2 16H19" />
      <g className="ck-a">
        <path d="M10.2 7.9a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.6-.9 1.2M12 13.1v.01" />
      </g>
    </IconSvg>
  )
}

/** The day is ticked. */
export function YearIcon(props: IconProps) {
  return (
    <IconSvg name="year" {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.3" />
      <path d="M3.5 10h17" />
      <path className="ck-a" d="M8 3v4M16 3v4" />
      <path className="ck-b" d="M8.8 15l2.3 2.2 4.2-4.2" pathLength="1" />
    </IconSvg>
  )
}

/** The bars grow. */
export function StatsIcon(props: IconProps) {
  return (
    <IconSvg name="stats" {...props}>
      <path className="ck-a" d="M5 20v-5.5" />
      <path className="ck-b" d="M12 20V4.5" />
      <path className="ck-c" d="M19 20v-9.5" />
    </IconSvg>
  )
}

/** The ink rocks. */
export function CreditsIcon(props: IconProps) {
  return (
    <IconSvg name="credits" {...props}>
      <path d="M12 3.2c3.7 4 6.8 7.4 6.8 11a6.8 6.8 0 0 1-13.6 0c0-3.6 3.1-7 6.8-11z" />
      <path className="ck-a" d="M8.4 14.6c1.2-.9 2.4-.9 3.6 0s2.4.9 3.6 0" />
    </IconSvg>
  )
}

/** The arrow leaves the page. */
export function ExportIcon(props: IconProps) {
  return (
    <IconSvg name="export" {...props}>
      <path d="M11 20.5H6.8a2.3 2.3 0 0 1-2.3-2.3V5.8a2.3 2.3 0 0 1 2.3-2.3h5.7l5 5v1.7" />
      <path className="ck-a" d="M11 15.5h9.5M17 12l3.5 3.5L17 19" />
    </IconSvg>
  )
}

/** The faders slide. */
export function SettingsIcon(props: IconProps) {
  return (
    <IconSvg name="settings" {...props}>
      <path d="M3.5 7.5h17M3.5 16.5h17" />
      <path className="ck-a" d="M15.5 4v7" />
      <path className="ck-b" d="M8.5 13v7" />
    </IconSvg>
  )
}

/** The crown rises. */
export function PremiumIcon(props: IconProps) {
  return (
    <IconSvg name="premium" {...props}>
      <path
        className="ck-a"
        d="M5.6 16.8L3.8 7l4.4 3.7L12 4.5l3.8 6.2L20.2 7l-1.8 9.8z"
      />
      <path d="M5.6 20.5h12.8" />
    </IconSvg>
  )
}

type MenuFoldIconProps = IconProps & {
  /** The menu is folded: the column is narrow and the chevron points out. */
  shut?: boolean
}

/** The column slides shut. */
export function MenuFoldIcon({ shut, ...rest }: MenuFoldIconProps) {
  return (
    <IconSvg name="menu" on={shut} {...rest}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.3" />
      <path className="ck-a" d="M10 4.5v15" />
      <path className="ck-b" d="M16.4 9.5L13.9 12l2.5 2.5" />
    </IconSvg>
  )
}

export type { IconComponent, IconProps } from './icon-svg'
