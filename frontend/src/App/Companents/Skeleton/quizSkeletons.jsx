import { Skeleton, createItems } from "./baseSkeleton.jsx";

function QuizCardSkeleton() {
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-5 w-40 rounded-full" />
          <Skeleton className="h-3 w-28 rounded-full" />
        </div>
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>

      <div className="space-y-2">
        {createItems(6).map((index) => (
          <Skeleton key={index} className="h-4 w-full rounded-full" />
        ))}
      </div>

      <Skeleton className="mt-auto h-10 w-full rounded-lg" />
    </article>
  );
}

export function QuizListSkeleton() {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-transparent px-3 py-4 sm:px-4 md:px-6">
      <div className="mx-auto max-w-6xl space-y-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <Skeleton className="h-3 w-16 rounded-full" />
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-3">
              <Skeleton className="h-9 w-52 rounded-full" />
              <Skeleton className="h-4 w-80 max-w-full rounded-full" />
            </div>
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
        </section>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {createItems(6).map((index) => (
            <QuizCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function QuizSessionSkeleton() {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-transparent px-3 py-4 sm:px-4 md:px-6">
      <div className="mx-auto max-w-6xl space-y-3">
        <header className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Skeleton className="h-8 w-24 rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-44 rounded-full" />
                <Skeleton className="h-3 w-24 rounded-full" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
          </div>

          <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
        </header>

        <div className="grid gap-3 xl:grid-cols-[248px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <Skeleton className="h-3 w-20 rounded-full" />
            <Skeleton className="mt-2 h-8 w-16 rounded-full" />
            <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
            <Skeleton className="mt-3 h-3 w-24 rounded-full" />
            <div className="mt-4 grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-4">
              {createItems(12).map((index) => (
                <Skeleton key={index} className="h-8 w-full rounded-lg" />
              ))}
            </div>
          </aside>

          <section className="space-y-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <Skeleton className="h-3 w-32 rounded-full" />
              <div className="mt-4 space-y-3">
                <Skeleton className="h-6 w-full rounded-full" />
                <Skeleton className="h-6 w-4/5 rounded-full" />
              </div>
              <div className="mt-5 space-y-3">
                {createItems(4).map((index) => (
                  <Skeleton key={index} className="h-14 w-full rounded-xl" />
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex w-full gap-2 sm:w-auto">
                  <Skeleton className="h-10 flex-1 rounded-lg sm:w-24 sm:flex-none" />
                  <Skeleton className="h-10 flex-1 rounded-lg sm:w-24 sm:flex-none" />
                </div>
                <Skeleton className="h-10 w-full rounded-lg sm:w-32" />
              </div>
            </article>
          </section>
        </div>
      </div>
    </div>
  );
}
