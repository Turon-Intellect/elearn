import {
  CalendarDateRangeIcon,
  ClockIcon,
  DocumentTextIcon,
  PlayIcon,
  ShieldCheckIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import {
  canStartQuizByUiRule,
  clampPercent,
  formatDateTime,
  getAccessModeLabel,
  getStartBlockedReason,
  getTeacherName,
} from "../quizUtils.js";

export default function QuizCard({
  quiz,
  isStarting,
  isSubmittingDisabled,
  onStart,
}) {
  const canStart = canStartQuizByUiRule(quiz);
  const remainingAttempts = Number(quiz?.remaining_attempts);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.9rem] border border-white/70 bg-white/90 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_90px_rgba(14,165,233,0.14)] dark:border-white/10 dark:bg-slate-950/85">
      <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-sky-500 via-cyan-400 to-emerald-400" />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-extrabold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <DocumentTextIcon className="h-4 w-4" />
            {quiz?.category?.title || "Kategoriya"}
          </div>

          <h2 className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">
            {quiz.title || "Test nomi yo'q"}
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
            Xavfsiz sessiya, aniq jarayon va yakuniy natija paneli bilan ishlaydi.
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold ${
            canStart
              ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
              : "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
          }`}
        >
          {canStart ? "Ochiq" : "Yopiq"}
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
            Tuzilma
          </p>
          <p className="mt-3 text-lg font-extrabold text-slate-950 dark:text-white">
            {quiz.questions_count ?? 0} savol
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {quiz.time_limit_minutes ?? 0} daqiqa cheklov
          </p>
        </div>

        <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
            O'tish
          </p>
          <p className="mt-3 text-lg font-extrabold text-slate-950 dark:text-white">
            {clampPercent(quiz.pass_percent ?? 0)}%
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {getAccessModeLabel(quiz.access_mode)}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-2 rounded-[1.5rem] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <UserIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          {getTeacherName(quiz.teacher)}
        </p>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <ShieldCheckIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          Sessiya tark etilsa qayta boshidan boshlanadi
        </p>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <ClockIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          {quiz.access_mode === "selected"
            ? `Urinish: ${quiz.attempts_used ?? 0}/${quiz.max_attempts ?? 0}${
                Number.isFinite(remainingAttempts) ? `, qolgan ${remainingAttempts}` : ""
              }`
            : "Ochiq rejim bo'yicha ishlaydi"}
        </p>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <CalendarDateRangeIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          Boshlanishi: {formatDateTime(quiz.available_from)}
        </p>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <CalendarDateRangeIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          Tugashi: {formatDateTime(quiz.available_until)}
        </p>
      </div>

      <div className="mt-5 flex flex-1 flex-col justify-end">
        {!canStart ? (
          <div className="rounded-[1.35rem] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <p className="font-semibold">Boshlash bloklangan</p>
            <p className="mt-1 leading-6">{getStartBlockedReason(quiz)}</p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => onStart(quiz)}
          disabled={!canStart || isSubmittingDisabled}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-[1.2rem] px-4 py-3 text-sm font-semibold transition-all ${
            canStart
              ? "bg-slate-900 text-white shadow-lg shadow-slate-900/10 hover:-translate-y-0.5 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              : "cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
          } ${
            isSubmittingDisabled && !isStarting ? "cursor-not-allowed opacity-70" : ""
          } ${!canStart ? "mt-4" : ""}`}
        >
          <PlayIcon className="h-4 w-4" />
          {isStarting ? "Sessiya tayyorlanmoqda..." : "Testni boshlash"}
        </button>
      </div>
    </article>
  );
}
