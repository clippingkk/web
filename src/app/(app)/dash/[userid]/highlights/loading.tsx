import Skeleton from '@annatarhe/lake-ui/skeleton'
import Spinner from '@annatarhe/lake-ui/spinner'

import { ClippingCardSkeleton } from '@/components/clipping/clipping-card-skeleton'
import Page from '@/components/layout/page'
import PageHeaderSkeleton from '@/components/layout/page-header-skeleton'

function Loading() {
  return (
    <Page width="wide" className="gap-6">
      <PageHeaderSkeleton />
      <div className="@page-lg:grid-cols-4 grid grid-cols-2 gap-2.5">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="rounded-lake-panel h-[86px]" />
        ))}
      </div>
      <Skeleton className="rounded-lake-control h-9" />
      <div className="@page-md:grid-cols-2 @page-xl:grid-cols-3 grid gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <ClippingCardSkeleton key={index} />
        ))}
      </div>
      <Spinner size="sm" className="sr-only" />
    </Page>
  )
}

export default Loading
