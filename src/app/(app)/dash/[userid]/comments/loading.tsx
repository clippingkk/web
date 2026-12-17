import Skeleton from '@annatarhe/lake-ui/skeleton'

import Page from '@/components/layout/page'
import PageHeaderSkeleton from '@/components/layout/page-header-skeleton'

function Loading() {
  return (
    <Page width="reading">
      <PageHeaderSkeleton />
      <div aria-hidden="true" className="flex flex-col gap-12">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex flex-col gap-5">
            <div className="border-lake-line flex items-center gap-4 border-b pb-4">
              <Skeleton className="@page-sm:w-12 aspect-[2/3] w-11" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton shape="text" className="w-48" />
                <Skeleton shape="text" className="w-24" />
              </div>
            </div>
            <div className="@page-sm:pl-16 flex flex-col gap-3">
              <Skeleton shape="text" className="w-24" />
              <Skeleton shape="text" lines={3} />
            </div>
          </div>
        ))}
      </div>
    </Page>
  )
}

export default Loading
