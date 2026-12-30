import { useId } from 'react'

import { cn } from '@/lib/utils'

import {
  LOGO_BAND_PATH,
  LOGO_GAP,
  LOGO_K,
  LOGO_K_PLACE,
  LOGO_VIEW_BOX,
} from './logo-shapes'

type LogoMarkProps = {
  className?: string
  /**
   * What the band is doing (src/styles/icons.css): `working` runs while
   * something is on its way, `done` is drawn once. At rest it is drawn again
   * when the link or button around it is hovered.
   */
  state?: 'rest' | 'working' | 'done'
  /** 0 to 1: the band is as long as the work that is done. */
  progress?: number
}

/**
 * The ClippingKK mark: a Literata Bold K in pen blue over a highlighter band.
 * The band is masked a little wider than the K, so the gap reads on any
 * background and stays put while the band moves. Size it by height; the width
 * follows. Decorative: the text beside it says what is going on.
 */
function LogoMark({ className, state = 'rest', progress }: LogoMarkProps) {
  const mask = useId()
  return (
    <svg
      viewBox={LOGO_VIEW_BOX}
      aria-hidden="true"
      focusable="false"
      data-state={progress === undefined ? state : 'progress'}
      style={
        progress === undefined
          ? undefined
          : ({
              '--ck-logo-progress': Math.min(1, Math.max(0, progress)),
            } as React.CSSProperties)
      }
      className={cn('ck-logo h-6 w-auto shrink-0', className)}
    >
      <mask
        id={mask}
        maskUnits="userSpaceOnUse"
        x="0"
        y="100"
        width="1024"
        height="824"
      >
        <rect y="100" width="1024" height="824" fill="#fff" />
        <path
          transform={LOGO_K_PLACE}
          d={LOGO_K}
          fill="#000"
          stroke="#000"
          strokeWidth={LOGO_GAP}
          strokeLinejoin="round"
        />
      </mask>
      <g mask={`url(#${mask})`}>
        <path className="ck-logo-band fill-marker-solid" d={LOGO_BAND_PATH} />
      </g>
      <path
        className="fill-lake-accent-text"
        transform={LOGO_K_PLACE}
        d={LOGO_K}
      />
    </svg>
  )
}

export default LogoMark
