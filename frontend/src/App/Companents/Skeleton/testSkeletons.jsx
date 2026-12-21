import { Skeleton, createItems } from "./baseSkeleton.jsx";

export function TestSkeleton() {
  return (
    <div className="min-h-screen bg-transparent px-4 py-5 transition-colors sm:px-6 lg:px-8">
      <div className="app-shell">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Skeleton className="h-10 w-36 rounded-full" />
          <Skeleton className="h-10 w-32 rounded-full" />
        </div>

        <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="rounded-4xl border border-slate-200 bg-white/90 p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-3">
                <Skeleton className="h-3 w-28 rounded-full" />
                <Skeleton className="h-8 w-44 rounded-full" />
                <Skeleton className="h-4 w-36 rounded-full" />
              </div>
              <Skeleton className="h-14 w-14 rounded-[1.4rem]" />
            </div>

            <div className="mt-5 rounded-[1.7rem] bg-slate-900 p-5">
              <Skeleton className="h-3 w-20 rounded-full bg-white/15 dark:bg-white/10" />
              <Skeleton className="mt-4 h-12 w-24 rounded-full bg-white/20 dark:bg-white/10" />
              <Skeleton className="mt-4 h-2 w-full rounded-full bg-white/10 dark:bg-white/10" />
              <Skeleton className="mt-3 h-4 w-36 rounded-full bg-white/15 dark:bg-white/10" />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              {createItems(3).map((index) => (
                <div
                  key={index}
                  className="rounded-[1.35rem] border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
                >
                  <Skeleton className="h-3 w-24 rounded-full" />
                  <Skeleton className="mt-3 h-8 w-16 rounded-full" />
                  <Skeleton className="mt-2 h-4 w-32 rounded-full" />
                </div>
              ))}
            </div>

            <div className="mt-6">
              <Skeleton className="h-3 w-28 rounded-full" />
              <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6 xl:grid-cols-4">
                {createItems(12).map((index) => (
                  <Skeleton key={index} className="h-11 w-full rounded-2xl" />
                ))}
              </div>
            </div>
          </aside>

          <section className="overflow-hidden rounded-4xl border border-slate-200 bg-white/90 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-4">
                  <Skeleton className="h-8 w-28 rounded-full" />
                  <Skeleton className="h-8 w-full rounded-full" />
                  <Skeleton className="h-8 w-4/5 rounded-full" />
                  <Skeleton className="h-4 w-3/4 rounded-full" />
                </div>
                <div className="w-full max-w-xs rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
                  <Skeleton className="h-4 w-28 rounded-full" />
                  <Skeleton className="mt-3 h-2 w-full rounded-full" />
                  <Skeleton className="mt-3 h-4 w-36 rounded-full" />
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-8">
              <div className="grid gap-4">
                {createItems(4).map((index) => (
                  <div
                    key={index}
                    className="flex items-start gap-4 rounded-[1.6rem] border border-slate-200 p-5 dark:border-slate-800"
                  >
                    <Skeleton className="h-12 w-12 rounded-[1.1rem]" />
                    <div className="min-w-0 flex-1 space-y-3">
                      <Skeleton className="h-6 w-full rounded-full" />
                      <Skeleton className="h-6 w-3/4 rounded-full" />
                      <Skeleton className="h-3 w-20 rounded-full" />
                    </div>
                    <Skeleton className="h-8 w-8 rounded-full" />
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 p-5 dark:border-slate-800 sm:p-8">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                  <Skeleton className="h-5 w-80 max-w-full rounded-full" />
                  <Skeleton className="mt-2 h-4 w-64 max-w-full rounded-full" />
                </div>

                <div className="flex gap-2">
                  <Skeleton className="h-12 w-28 rounded-[1.2rem]" />
                  <Skeleton className="h-12 w-40 rounded-[1.2rem]" />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
