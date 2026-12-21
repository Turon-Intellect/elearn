import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  TrophyIcon,
  XCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid";
import {
  RetryButton,
  ResultHighlights,
  SummaryCard,
} from "./CourseQuizResultBits.jsx";
import {
  buildNarrative,
  clampPercent,
  formatCount,
  getPerformanceBand,
} from "./courseQuizResultUtils.js";

export default function CourseQuizResultModal({
  open,
  result,
  passPercent,
  contextLabel = "Kurs testi",
  title = "Test natijasi",
  primaryLabel = "Yopish",
  onClose,
  onPrimaryAction,
  onRetry,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, open]);

  if (!open || !result || typeof document === "undefined") return null;

  const totalQuestions = Number(result?.total_questions) || 0;
  const correctAnswers = Number(result?.correct_answers) || 0;
  const incorrectAnswers = Math.max(totalQuestions - correctAnswers, 0);
  const scorePercent = clampPercent(result?.percent);
  const requiredPercent =
    Number.isFinite(Number(passPercent)) ? clampPercent(passPercent) : null;
  const isPassed = Boolean(result?.is_passed);
  const bestPercent = Number.isFinite(Number(result?.best_percent))
    ? clampPercent(result?.best_percent)
    : null;
  const remainingAttempts = Number.isFinite(Number(result?.remaining_attempts))
    ? Math.max(0, Number(result?.remaining_attempts))
    : null;
  const timeExceeded =
    result?.time_exceeded === null || result?.time_exceeded === undefined
      ? null
      : Boolean(result?.time_exceeded);
  const progressWidth = `${scorePercent}%`;
  const scoreBand = getPerformanceBand(scorePercent);
  const narrative = buildNarrative({
    correctAnswers,
    incorrectAnswers,
    isPassed,
    requiredPercent,
    scorePercent,
    totalQuestions,
  });
  const scoreDelta =
    requiredPercent != null ? Math.abs(scorePercent - requiredPercent) : null;
  const scoreDeltaLabel =
    scoreDelta == null
      ? "Talab ko'rsatilmagan"
      : isPassed
        ? `Talabdan ${scoreDelta}% yuqori`
        : `${scoreDelta}% yetishmadi`;
  const scoreDeltaTone =
    scoreDelta == null ? "slate" : isPassed ? "emerald" : "amber";
  const primaryAction = onPrimaryAction ?? onClose;
  const summaryCards = [
    {
      label: "Foiz",
      value: `${scorePercent}%`,
      hint: isPassed
        ? "Natija muvaffaqiyatli yakunlandi."
        : "Yana bir urinish bilan natijani oshirish mumkin.",
      tone: isPassed ? "emerald" : "amber",
    },
    {
      label: "To'g'ri",
      value: `${formatCount(correctAnswers)}/${formatCount(totalQuestions)}`,
      hint: "To'g'ri belgilangan savollar soni.",
      tone: "blue",
    },
    {
      label: "Xato",
      value: formatCount(incorrectAnswers),
      hint: "Qayta ko'rib chiqish kerak bo'lgan savollar.",
      tone: "slate",
    },
    {
      label: requiredPercent != null ? "Talab" : "Daraja",
      value: requiredPercent != null ? `${requiredPercent}%` : scoreBand.label,
      hint:
        requiredPercent != null
          ? "Testdan o'tish uchun kerak bo'lgan minimum."
          : scoreBand.hint,
      tone: requiredPercent != null ? "amber" : "slate",
    },
  ];

  if (bestPercent != null) {
    summaryCards.push({
      label: "Eng yaxshi",
      value: `${bestPercent}%`,
      hint:
        bestPercent > scorePercent
          ? `Eng yaxshi natijangiz bundan ${bestPercent - scorePercent}% yuqori.`
          : "Bu hozircha eng yaxshi natijangiz.",
      tone: bestPercent > scorePercent ? "blue" : "emerald",
    });
  }

  if (remainingAttempts != null) {
    summaryCards.push({
      label: "Qolgan urinish",
      value: formatCount(remainingAttempts),
      hint:
        remainingAttempts > 0
          ? "Xohlasangiz yana urinib ko'rishingiz mumkin."
          : "Mavjud urinishlar limiti tugagan.",
      tone: remainingAttempts > 0 ? "blue" : "amber",
    });
  }

  if (timeExceeded != null) {
    summaryCards.push({
      label: "Vaqt holati",
      value: timeExceeded ? "Tugadi" : "Normada",
      hint: timeExceeded
        ? "Javoblar vaqt tugashi bilan yuborilgan."
        : "Test ajratilgan vaqt ichida yakunlangan.",
      tone: timeExceeded ? "amber" : "emerald",
    });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/72 p-3 backdrop-blur-md sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-quiz-result-title"
        className="relative flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[1.75rem] border border-white/70 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.32)] dark:border-white/10 dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={`absolute inset-x-0 top-0 h-1.5 ${
            isPassed ? "bg-emerald-500" : "bg-amber-500"
          }`}
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white"
          aria-label="Modalni yopish"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        <div className="min-h-0 overflow-y-auto px-4 pb-4 pt-5 sm:px-5 sm:pb-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-[1.2rem] ${
                    isPassed
                      ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
                  }`}
                >
                  {isPassed ? (
                    <TrophyIcon className="h-8 w-8" />
                  ) : (
                    <XCircleIcon className="h-8 w-8" />
                  )}
                </div>

                <div className="min-w-0 pr-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10px] font-extrabold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {contextLabel}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] font-extrabold ${
                        isPassed
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      }`}
                    >
                      {isPassed ? "O'tdi" : "Qayta urinib ko'ring"}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-extrabold text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                      {scoreBand.label}
                    </span>
                  </div>

                  <h3
                    id="course-quiz-result-title"
                    className="mt-3 text-2xl font-extrabold text-slate-950 dark:text-white"
                  >
                    {isPassed
                      ? "Natija muvaffaqiyatli"
                      : "Natijani yana yaxshilash mumkin"}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {title}. {scoreBand.hint}
                  </p>

                  <ResultHighlights
                    correctAnswers={correctAnswers}
                    formatCount={formatCount}
                    scoreDeltaLabel={scoreDeltaLabel}
                    scoreDeltaTone={scoreDeltaTone}
                    timeExceeded={timeExceeded}
                  />
                </div>
              </div>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_230px]">
                <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Qisqa xulosa
                  </p>
                  <h4 className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                    {narrative.title}
                  </h4>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {narrative.description}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {narrative.note}
                  </p>
                </div>

                <div
                  className={`rounded-[1.4rem] border p-4 ${
                    isPassed
                      ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                      : "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
                  }`}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    Umumiy natija
                  </p>
                  <p className="mt-2 text-4xl font-extrabold text-slate-950 dark:text-white">
                    {scorePercent}%
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {isPassed
                      ? "Talab bajarildi va natija saqlandi."
                      : "Yana bir urinish bilan natijani oshirish mumkin."}
                  </p>
                </div>
              </div>

              <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Natija chizig'i
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
                      {scorePercent}%
                    </p>
                  </div>

                  {requiredPercent != null ? (
                    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-right dark:border-slate-700 dark:bg-slate-950">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        O'tish talabi
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 dark:text-white">
                        {requiredPercent}%
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isPassed
                        ? "bg-linear-to-r from-emerald-400 to-emerald-600"
                        : "bg-linear-to-r from-amber-400 to-amber-600"
                    }`}
                    style={{ width: progressWidth }}
                  />
                  {requiredPercent != null ? (
                    <div
                      className="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950/80 dark:bg-white/90"
                      style={{ left: `${requiredPercent}%` }}
                    />
                  ) : null}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>0%</span>
                  {requiredPercent != null ? (
                    <span>Talab: {requiredPercent}%</span>
                  ) : (
                    <span>Talab belgilanmagan</span>
                  )}
                  <span>100%</span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {summaryCards.map((card) => (
                  <SummaryCard key={`${card.label}-${card.value}`} {...card} />
                ))}
              </div>

              <div className="flex flex-col gap-2 rounded-[1.4rem] border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                <RetryButton onRetry={onRetry} />

                <button
                  type="button"
                  onClick={primaryAction}
                  className={`inline-flex items-center justify-center gap-2 rounded-[1rem] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 ${
                    isPassed
                      ? "bg-emerald-600 shadow-emerald-500/25 hover:bg-emerald-700"
                      : "bg-slate-900 shadow-slate-900/20 hover:bg-slate-950 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                  }`}
                >
                  {primaryLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
