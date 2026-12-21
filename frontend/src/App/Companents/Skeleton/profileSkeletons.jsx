import { Skeleton, createItems } from "./baseSkeleton.jsx";

export function ProfileSkeleton() {
  return (
    <div className="flex h-[calc(100vh-64px)] w-full flex-col overflow-hidden transition-colors duration-300 md:flex-row">
      <div className="relative flex h-90 w-full flex-col items-center justify-center overflow-hidden bg-linear-to-br from-blue-50/78 to-indigo-100/66 p-8 backdrop-blur-xl dark:from-slate-950/78 dark:via-[#0f172a]/74 dark:to-indigo-950/70 md:h-full md:w-5/12">
        <div className="relative z-10 w-full max-w-sm">
          <div className="mb-6 overflow-hidden rounded-2xl border-4 border-white bg-white shadow-2xl dark:border-white/10 dark:bg-slate-800">
            <Skeleton className="aspect-3/4 w-full" />
          </div>

          <div className="flex flex-col items-center gap-4">
            <Skeleton className="h-10 w-64 rounded-full" />
            <Skeleton className="h-9 w-32 rounded-full" />
            <Skeleton className="h-12 w-36 rounded-2xl" />
          </div>
        </div>
      </div>

      <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto bg-white/82 p-8 backdrop-blur-xl dark:bg-slate-950/80 md:w-7/12 md:p-12">
        <div>
          <div className="space-y-3">
            <Skeleton className="h-3 w-28 rounded-full" />
            <Skeleton className="h-12 w-72 rounded-full" />
            <Skeleton className="h-5 w-80 max-w-full rounded-full" />
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            {createItems(8).map((index) => (
              <div
                key={index}
                className="rounded-2xl border border-gray-100 bg-gray-50 p-5 dark:border-slate-700/40 dark:bg-slate-800/70"
              >
                <Skeleton className="h-4 w-24 rounded-full" />
                <Skeleton className="mt-4 h-8 w-3/4 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200 pt-8 dark:border-slate-800">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="mx-auto mt-4 h-3 w-24 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ProfileCoursesSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {createItems(5).map((index) => (
        <article
          key={index}
          className="w-full rounded-2xl border border-slate-200 bg-white p-4 md:p-5 dark:border-slate-700 dark:bg-slate-800/35"
        >
          <div className="grid w-full items-start gap-4 sm:grid-cols-[96px_minmax(0,1fr)] lg:grid-cols-[96px_minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
            <Skeleton className="h-24 w-full rounded-xl sm:w-24" />
            <div className="space-y-3">
              <Skeleton className="h-5 w-3/4 rounded-full" />
              <Skeleton className="h-4 w-full rounded-full" />
              <Skeleton className="h-4 w-4/5 rounded-full" />
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/70">
              <Skeleton className="h-3 w-16 rounded-full" />
              <div className="mt-3 space-y-2">
                <Skeleton className="h-3 w-full rounded-full" />
                <Skeleton className="h-3 w-4/5 rounded-full" />
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/70">
              <Skeleton className="h-3 w-16 rounded-full" />
              <div className="mt-3 flex items-center gap-1">
                {createItems(5).map((star) => (
                  <Skeleton key={star} className="h-4 w-4 rounded-full" />
                ))}
              </div>
            </div>
            <Skeleton className="h-12 w-full rounded-xl lg:w-40" />
          </div>
        </article>
      ))}
    </div>
  );
}
