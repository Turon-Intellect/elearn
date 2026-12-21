import { Skeleton, cn, createItems } from "./baseSkeleton.jsx";

function SkeletonHeader({ reverse = false, showBack = false, titleWidth = "w-56" }) {
  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
      <div
        className={cn(
          "flex flex-col gap-4 border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between md:px-6",
          reverse ? "md:flex-row-reverse" : "",
        )}
      >
        {showBack ? <Skeleton className="h-14 w-14 shrink-0 rounded-3xl" /> : null}
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-1 rounded-full" />
          <Skeleton className={cn("h-9 rounded-xl", titleWidth)} />
        </div>
      </div>
    </div>
  );
}

function RatingSkeleton() {
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="flex items-center gap-1">
        {createItems(5).map((index) => (
          <Skeleton key={index} className="h-4 w-4 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-3 w-10 rounded-full" />
    </div>
  );
}

export function CategoriesSkeleton() {
  return (
    <div className="min-h-screen bg-transparent transition-colors duration-500">
      <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
        <SkeletonHeader reverse showBack titleWidth="w-52 md:w-64" />

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {createItems(10).map((index) => (
            <div
              key={index}
              className="flex min-h-[27rem] flex-col overflow-hidden rounded-[1.35rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80"
            >
              <div className="p-3.5 pb-0">
                <Skeleton className="h-44 rounded-[1rem]" />
              </div>
              <div className="flex grow flex-col justify-between px-5 pb-5 pt-4">
                <div>
                  <Skeleton className="h-6 w-4/5 rounded-xl" />
                  <Skeleton className="mt-3 h-px w-full rounded-full" />
                </div>
                <RatingSkeleton />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function CoursesSkeleton() {
  return (
    <div className="min-h-screen bg-transparent transition-colors duration-500">
      <main className="mx-auto flex w-full max-w-[1600px] flex-col px-4 py-5 md:px-6 md:py-8">
        <SkeletonHeader showBack titleWidth="w-48 md:w-60" />

        <div className="mt-6 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {createItems(8).map((index) => (
            <div
              key={index}
              className="flex min-h-[32rem] flex-col overflow-hidden rounded-[1.35rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80"
            >
              <div className="p-3.5 pb-0">
                <Skeleton className="h-44 rounded-[1rem]" />
              </div>

              <div className="flex grow flex-col justify-between px-5 pb-5 pt-4">
                <div>
                  <Skeleton className="h-6 w-4/5 rounded-xl" />
                  <div className="mt-4 rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                    <Skeleton className="h-3 w-16 rounded-full" />
                    <Skeleton className="mt-2 h-4 w-32 rounded-full" />
                  </div>
                  <Skeleton className="my-4 h-px w-full rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-full rounded-full" />
                    <Skeleton className="h-3 w-11/12 rounded-full" />
                    <Skeleton className="h-3 w-4/5 rounded-full" />
                  </div>
                </div>

                <RatingSkeleton />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function CommentsSkeleton({ rows = 3 }) {
  return (
    <div className="mt-8 rounded-4xl border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:border-white/5 dark:bg-[#111] md:p-10">
      <div className="mb-8 flex items-center gap-3">
        <Skeleton className="h-6 w-1.5 rounded-full" />
        <Skeleton className="h-4 w-36 rounded-full" />
      </div>

      <div className="mb-12">
        <Skeleton className="min-h-30 w-full rounded-2xl" />
        <div className="mt-3 flex justify-end">
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
      </div>

      <div className="space-y-6">
        {createItems(rows).map((index) => (
          <div key={index} className="flex gap-4">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1">
              <div className="w-full rounded-2xl rounded-tl-none border border-slate-100 p-4 dark:border-white/5">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <Skeleton className="h-4 w-32 rounded-full" />
                  <Skeleton className="h-3 w-20 rounded-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-3 w-full rounded-full" />
                  <Skeleton className="h-3 w-11/12 rounded-full" />
                  <Skeleton className="h-3 w-4/5 rounded-full" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex justify-center">
        <Skeleton className="h-9 w-32 rounded-full" />
      </div>
    </div>
  );
}

export function VideosSkeleton() {
  return (
    <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-white">
      <div className="mx-auto max-w-450 px-6 py-12">
        <div className="mb-10 rounded-4xl border border-slate-100 bg-white p-8 shadow-2xl dark:border-white/5 dark:bg-[#0f0f0f]">
          <Skeleton className="h-3 w-28 rounded-full" />
          <Skeleton className="mt-5 h-10 w-full max-w-2xl rounded-full" />
          <Skeleton className="mt-4 h-5 w-full max-w-xl rounded-full" />
        </div>

        <div className="grid grid-cols-1 gap-10 xl:grid-cols-12">
          <div className="order-2 space-y-10 xl:order-1 xl:col-span-8">
            <Skeleton className="aspect-video w-full rounded-4xl" />

            <div className="rounded-4xl border border-slate-100 bg-white p-10 shadow-2xl dark:border-white/5 dark:bg-[#0f0f0f]">
              <Skeleton className="h-12 w-1 rounded-full" />
              <Skeleton className="mt-6 h-3 w-32 rounded-full" />
              <div className="mt-4 space-y-3">
                <Skeleton className="h-7 w-full rounded-full" />
                <Skeleton className="h-7 w-5/6 rounded-full" />
              </div>
              <div className="mt-8 flex gap-2">
                {createItems(5).map((index) => (
                  <Skeleton key={index} className="h-8 w-8 rounded-full" />
                ))}
              </div>
              <Skeleton className="mt-6 h-12 w-44 rounded-2xl" />
            </div>

            <CommentsSkeleton />
          </div>

          <div className="order-1 xl:order-2 xl:col-span-4">
            <div className="rounded-4xl border border-slate-100 bg-white p-6 shadow-2xl dark:border-white/5 dark:bg-[#0f0f0f]">
              <Skeleton className="h-5 w-36 rounded-full" />
              <div className="mt-6 space-y-4">
                {createItems(4).map((section) => (
                  <div
                    key={section}
                    className="rounded-3xl border border-slate-100 p-4 dark:border-white/5"
                  >
                    <Skeleton className="h-4 w-3/5 rounded-full" />
                    <div className="mt-4 space-y-3">
                      {createItems(3).map((item) => (
                        <div key={item} className="flex items-center gap-3">
                          <Skeleton className="h-8 w-8 rounded-full" />
                          <div className="flex-1 space-y-2">
                            <Skeleton className="h-3 w-full rounded-full" />
                            <Skeleton className="h-3 w-2/3 rounded-full" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
