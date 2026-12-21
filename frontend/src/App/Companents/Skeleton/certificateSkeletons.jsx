import { Skeleton, createItems } from "./baseSkeleton.jsx";

export function CertificatesSkeleton() {
  return (
    <div className="min-h-screen bg-transparent text-slate-900 transition-colors dark:text-slate-100">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-8">
          <div className="space-y-3">
            <Skeleton className="h-8 w-44 rounded-full" />
            <Skeleton className="h-4 w-60 rounded-full" />
          </div>
          <Skeleton className="h-10 w-24 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 xl:col-span-4">
            <Skeleton className="h-4 w-40 rounded-full" />
            {createItems(5).map((index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
              >
                <Skeleton className="h-5 w-32 rounded-full" />
                <Skeleton className="mt-3 h-4 w-full rounded-full" />
                <Skeleton className="mt-2 h-3 w-24 rounded-full" />
                <Skeleton className="mt-4 h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 md:p-4 xl:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-6 w-56 rounded-full" />
                <Skeleton className="h-4 w-72 max-w-full rounded-full" />
              </div>
              <Skeleton className="h-10 w-44 rounded-xl" />
            </div>

            <div className="rounded-2xl bg-slate-100 p-3 dark:bg-slate-950 md:p-4">
              <Skeleton className="aspect-[1.414/1] w-full rounded-3xl" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
