import {
  ArrowPathIcon,
  ChartBarIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/solid";

export function SummaryCard({ label, value, hint, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100",
    blue:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200",
    emerald:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
    amber:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
  };

  return (
    <div className={`rounded-[1.2rem] border p-3.5 ${toneClasses[tone]}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-wide opacity-70">
        {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold">{value}</p>
      <p className="mt-1.5 text-xs leading-5 opacity-75">{hint}</p>
    </div>
  );
}

export function InsightPill({ icon: Icon, label, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    blue:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200",
    emerald:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
    amber:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
  };

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${toneClasses[tone]}`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </span>
  );
}

export function ResultHighlights({
  correctAnswers,
  formatCount,
  scoreDeltaLabel,
  scoreDeltaTone,
  timeExceeded,
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <InsightPill
        icon={ChartBarIcon}
        label={scoreDeltaLabel}
        tone={scoreDeltaTone}
      />
      <InsightPill
        icon={CheckBadgeIcon}
        label={`${formatCount(correctAnswers)} ta to'g'ri javob`}
        tone="blue"
      />
      {timeExceeded ? (
        <InsightPill
          icon={ExclamationTriangleIcon}
          label="Vaqt tugashi bilan yakunlandi"
          tone="amber"
        />
      ) : null}
    </div>
  );
}

export function RetryButton({ onRetry }) {
  if (typeof onRetry !== "function") {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex items-center justify-center gap-2 rounded-[1rem] border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
    >
      <ArrowPathIcon className="h-5 w-5" />
      Qayta urinib ko'rish
    </button>
  );
}
