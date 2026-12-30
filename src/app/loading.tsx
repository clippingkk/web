import LogoMark from '@/components/shell/logo-mark'

/**
 * Also the root layout's Suspense fallback, so it renders before providers
 * and the language cookie are available: no copy beyond the brand mark, whose
 * band runs meanwhile, and a label for screen readers.
 */
function Loading() {
  return (
    <div className="bg-lake-canvas text-lake-fg flex min-h-dvh w-full flex-col items-center justify-center gap-6 px-6">
      <LogoMark className="h-14" state="working" />
      <output className="sr-only">Loading ClippingKK</output>
    </div>
  )
}

export default Loading
