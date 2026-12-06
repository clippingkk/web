import Spinner from '@annatarhe/lake-ui/spinner'

/** The story opens on its dark cover; wait on the same ground. */
function Loading() {
  return (
    <div className="wr-root wr-ink flex h-dvh items-center justify-center bg-(--wr-bg) text-(--wr-fg)">
      <Spinner />
    </div>
  )
}

export default Loading
