import {
  ArrowRightIcon,
  PencilSquareIcon,
  PlayCircleIcon,
} from "@heroicons/react/24/outline";
import { cn, formatNumber, getLiveQuizStatusMeta } from "../utils/liveQuizFormatters.js";
import {
  getLiveQuizStatusClass,
  liveQuizAccentTextClass,
  liveQuizBodyClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSecondaryClass,
  liveQuizChipClass,
  liveQuizHeadingClass,
  liveQuizMetricHelperClass,
  liveQuizMetricToneMap,
  liveQuizMiniCardClass,
  liveQuizMutedClass,
  liveQuizShellClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export function LiveQuizPanel({ title, subtitle, badge, aside, className, children }) {
  const hasHeader = title || subtitle || badge || aside;

  return (
    <section className={cn(liveQuizShellClass, "p-5 md:p-6", className)}>
      {hasHeader ? (
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          {badge ? <div className={liveQuizChipClass}>{badge}</div> : null}
          {title ? (
            <h2 className={cn("mt-3 text-[1.45rem] font-semibold tracking-tight", liveQuizHeadingClass)}>{title}</h2>
          ) : null}
          {subtitle ? (
            <p className={cn("mt-2 max-w-2xl text-sm leading-6", liveQuizBodyClass)}>{subtitle}</p>
          ) : null}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
        </div>
      ) : null}
      {children ? <div className={hasHeader ? "mt-6" : ""}>{children}</div> : null}
    </section>
  );
}

export function LiveQuizMetricCard({ icon: Icon, label, value, helper, tone = "cyan" }) {
  const palette = liveQuizMetricToneMap[tone] || liveQuizMetricToneMap.cyan;

  return (
    <article className={cn("relative overflow-hidden rounded-2xl p-5", palette.shell)}>
      <div className="flex items-start justify-between gap-4">
        <div className={cn("flex h-11 w-11 items-center justify-center rounded-lg", palette.icon)}>
          {Icon ? <Icon className="h-6 w-6" /> : null}
        </div>
        <div className="mt-1 h-2 w-16 rounded-full bg-slate-200/80 dark:bg-slate-700/80" />
      </div>
      <div className={cn("mt-5 text-3xl font-bold", liveQuizHeadingClass)}>{value}</div>
      <div className={cn("mt-2 text-sm font-semibold", palette.label)}>
        {label}
      </div>
      {helper ? <p className={cn("mt-3 text-sm leading-6", liveQuizMetricHelperClass)}>{helper}</p> : null}
    </article>
  );
}

export function LiveQuizStatusBadge({ status }) {
  const meta = getLiveQuizStatusMeta(status);

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-extrabold",
        getLiveQuizStatusClass(meta.tone),
      )}
    >
      {meta.label}
    </div>
  );
}

export function LiveQuizCategoryUsageList({ items }) {
  const maxValue = Math.max(...items.map((item) => item.usageCount), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div
          key={item.id ?? item.title}
          className={cn(liveQuizSoftCardClass, "rounded-[1.4rem] p-4")}
        >
          <div className="flex items-center justify-between gap-3">
            <p className={cn("truncate text-sm font-semibold", liveQuizHeadingClass)}>{item.title}</p>
            <p className={cn("text-sm font-extrabold", liveQuizAccentTextClass)}>{formatNumber(item.usageCount)}</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-emerald-500"
              style={{ width: `${Math.max((item.usageCount / maxValue) * 100, 8)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LiveQuizTemplateCard({ quiz, onEdit, onHost }) {
  return (
    <article className={cn(liveQuizSoftCardClass, "rounded-[1.85rem] p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={liveQuizChipClass}>{quiz.subjectName}</div>
          <h3 className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>{quiz.title}</h3>
          <p className={cn("mt-2 text-sm leading-6", liveQuizBodyClass)}>
            {quiz.description || "Test tavsifi kiritilmagan."}
          </p>
        </div>

        <LiveQuizStatusBadge status={quiz.isActive ? "lobby" : "finished"} />
      </div>

      <div className="mt-5 grid gap-3 text-sm text-slate-700 dark:text-slate-300 sm:grid-cols-3">
        <div className={cn(liveQuizMiniCardClass, "rounded-2xl p-3")}>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>Savollar</p>
          <p className={cn("mt-2 text-lg font-extrabold", liveQuizHeadingClass)}>{formatNumber(quiz.totalQuestions)}</p>
        </div>
        <div className={cn(liveQuizMiniCardClass, "rounded-2xl p-3")}>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>O'qituvchi</p>
          <p className={cn("mt-2 truncate text-lg font-extrabold", liveQuizHeadingClass)}>{quiz.teacherName}</p>
        </div>
        <div className={cn(liveQuizMiniCardClass, "rounded-2xl p-3")}>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>Holat</p>
          <p className={cn("mt-2 text-lg font-extrabold", liveQuizHeadingClass)}>
            {quiz.isActive ? "Faol" : "Noaktiv"}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onEdit}
          className={cn(liveQuizButtonSecondaryClass, "px-4 py-3")}
        >
          <PencilSquareIcon className="h-4 w-4" />
          Tahrirlash
        </button>
        <button
          type="button"
          onClick={onHost}
          className={cn(liveQuizButtonPrimaryClass, "px-4 py-3")}
        >
          <PlayCircleIcon className="h-4 w-4" />
          Host qilish
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}


