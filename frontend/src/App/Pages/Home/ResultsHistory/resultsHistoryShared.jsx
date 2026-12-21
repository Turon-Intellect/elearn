import { ArrowPathIcon, ExclamationTriangleIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { Skeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import { SUMMARY_TONES } from "./resultsHistoryUtils.js";
export const SummaryCard = ({
  icon: Icon,
  label,
  value,
  tone = "blue",
  compact = false,
}) => {
  const theme = SUMMARY_TONES[tone] ?? SUMMARY_TONES.blue;
  return (
    <article
      className={`border shadow-sm transition-colors ${theme.shell} ${
        compact ? "rounded-xl px-3 py-2.5" : "rounded-xl px-3.5 py-3"
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex shrink-0 items-center justify-center rounded-lg ${theme.icon} ${
            compact ? "h-9 w-9" : "h-10 w-10"
          }`}
        >
          <Icon className={compact ? "h-5 w-5" : "h-6 w-6"} />
        </div>
        <div className="min-w-0">
          <p
            className={`font-bold leading-none text-[#1f2937] dark:text-white ${
              compact ? "text-[22px]" : "text-2xl"
            }`}
          >
            {value}
          </p>
          <p className={`mt-0.5 font-medium text-slate-600 dark:text-slate-300 ${compact ? "text-[12px]" : "text-[13px]"}`}>
            {label}
          </p>
        </div>
      </div>
    </article>
  );
};

export const FilterField = ({ label, children }) => (
  <label className="space-y-0.5">
    <span className="text-[11px] font-semibold text-[#64748b] dark:text-slate-400">
      {label}
    </span>
    {children}
  </label>
);

export const selectClassName =
  "w-full rounded-lg border border-[#dbe3ee] bg-white px-4 py-2.5 text-sm font-medium text-[#1f2937] outline-none transition placeholder:text-slate-400 focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-indigo-400";

export const AttemptStatusBadge = ({ children, tone = "slate" }) => {
  const tones = {
    slate:
      "border-transparent bg-[#eef2f7] text-[#475569] dark:bg-slate-800 dark:text-slate-300",
    green:
      "border-transparent bg-[#eafaf1] text-[#22c55e] dark:bg-emerald-500/10 dark:text-emerald-300",
    red:
      "border-transparent bg-[#fff1f2] text-[#ef4444] dark:bg-rose-500/10 dark:text-rose-300",
    amber:
      "border-transparent bg-[#fff7ed] text-[#f59e0b] dark:bg-amber-500/10 dark:text-amber-300",
    blue:
      "border-transparent bg-[#eef6ff] text-[#3b82f6] dark:bg-blue-500/10 dark:text-blue-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-[11px] font-semibold ${tones[tone] ?? tones.slate}`}
    >
      {children}
    </span>
  );
};

export const EmptyState = ({ title, description, actionLabel, onAction }) => (
  <div className="rounded-xl border border-dashed border-[#dbe3ee] bg-white px-6 py-12 text-center shadow-sm dark:border-slate-700 dark:bg-slate-950/70">
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
      <SparklesIcon className="h-6 w-6" />
    </div>
    <h3 className="mt-4 text-2xl font-bold text-slate-950 dark:text-white">
      {title}
    </h3>
    <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
      {description}
    </p>
    {actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
      >
        <ArrowPathIcon className="h-4 w-4" />
        {actionLabel}
      </button>
    ) : null}
  </div>
);

export const ErrorState = ({ title, description, onRetry }) => (
  <div className="rounded-xl border border-[#fecdd3] bg-[#fff1f2] px-6 py-10 text-center shadow-sm dark:border-rose-500/20 dark:bg-rose-500/10">
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-rose-500 text-white">
      <ExclamationTriangleIcon className="h-6 w-6" />
    </div>
    <h3 className="mt-4 text-2xl font-bold text-rose-950 dark:text-rose-100">
      {title}
    </h3>
    <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-rose-800 dark:text-rose-200">
      {description}
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="mt-5 inline-flex items-center gap-2 rounded-lg bg-rose-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-400"
    >
      <ArrowPathIcon className="h-4 w-4" />
      Qayta urinish
    </button>
  </div>
);


export const ResultsHistorySkeleton = () => (
  <div className="min-h-[calc(100vh-64px)] bg-transparent px-4 py-5 sm:px-6 lg:px-8">
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <section className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/80">
        <Skeleton className="h-5 w-48 rounded-md" />
        <Skeleton className="mt-4 h-4 w-[34rem] rounded-md max-w-full" />
        <Skeleton className="mt-2 h-4 w-[24rem] rounded-md max-w-full" />
      </section>

      <div className="grid gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/76"
          >
            <div className="flex items-center gap-4">
              <Skeleton className="h-11 w-11 rounded-lg" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-8 w-20 rounded-md" />
                <Skeleton className="mt-2 h-4 w-28 rounded-md" />
              </div>
            </div>
            <Skeleton className="mt-4 h-4 w-40 rounded-md" />
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/80">
        <div className="flex gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-40 rounded-lg" />
          ))}
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-20 rounded-md" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/80"
          >
            <Skeleton className="h-5 w-52 rounded-md" />
            <Skeleton className="mt-3 h-4 w-64 rounded-md" />
            <div className="mt-6 space-y-3">
              {Array.from({ length: 2 }, (_, rowIndex) => (
                <Skeleton key={rowIndex} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  </div>
);

