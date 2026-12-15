/// <reference types="react/canary" />
import * as React from 'react'

/**
 * React's `<ViewTransition>`. The App Router runs React canary, which has it;
 * the plain React build the tests run on does not, so there it renders its
 * children unchanged. Browsers without the View Transitions API, and readers
 * who ask for reduced motion (see `motion.css`), get an instant change.
 *
 * It animates only updates React runs as Transitions: route changes,
 * `startTransition`, `useDeferredValue` and Suspense reveals.
 */
type Props = React.ViewTransitionProps

const Native = (
  React as unknown as { ViewTransition?: React.ComponentType<Props> }
).ViewTransition

function Passthrough({ children }: Props) {
  return <>{children}</>
}

export const ViewTransition: React.ComponentType<Props> = Native ?? Passthrough

/**
 * The page's own content, crossfading on a route change while the header
 * stays put. Put it in each `page.tsx`: layouts persist across navigations,
 * so enter and exit never fire there.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="ck-page" exit="ck-page" default="none">
      {children}
    </ViewTransition>
  )
}
