import { useEffect } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { AttemptStatusBadge, EmptyState } from "../ResultsHistory/resultsHistoryShared.jsx";
import { formatDateTime, formatNumber, formatPercent } from "../ResultsHistory/resultsHistoryUtils.js";
export const AttemptDetailDrawer = ({ detail, onClose }) => {
  useEffect(() => {
    if (!detail) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [detail, onClose]);

  if (!detail) return null;

  return (
    <div className="fixed inset-0 z-[90]">
      <button
        type="button"
        aria-label="Urinish tafsilotlarini yopish"
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={onClose}
      />

      <aside className="absolute right-0 top-0 h-full w-full max-w-2xl overflow-y-auto border-l border-slate-200 bg-white px-5 py-5 shadow-[0_30px_120px_rgba(15,23,42,0.22)] dark:border-slate-800 dark:bg-[#050b16] sm:px-7">
        <div className="sticky top-0 z-10 mb-6 rounded-[1.8rem] border border-slate-200/80 bg-white/92 p-5 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/92">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                Urinish tafsilotlari
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                {detail.student.fullName}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {detail.contextLabel}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                Hemis ID
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {detail.student.hemisId || "-"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                Guruh
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {detail.student.group.name || "Guruh yo'q"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                Urinishlar
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {formatNumber(detail.attempts.length)}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {detail.attempts.length === 0 ? (
            <EmptyState
              title="Urinishlar topilmadi"
              description="Tanlangan talaba uchun urinish tafsilotlari backenddan qaytmadi."
            />
          ) : (
            detail.attempts.map((attempt, index) => (
              <article
                key={attempt.id ?? `${detail.student.id || detail.student.hemisId || "attempt"}-${index}`}
                className="rounded-[1.8rem] border border-slate-200/80 bg-white/90 p-5 shadow-[0_20px_60px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950/80"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                      Urinish #{attempt.id ?? index + 1}
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
                      {formatPercent(attempt.percent)}
                    </p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {formatNumber(attempt.correctAnswers)} / {formatNumber(attempt.totalQuestions)} to'g'ri javob
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <AttemptStatusBadge tone={attempt.isPassed ? "green" : "red"}>
                      {attempt.isPassed ? "O'tgan" : "Yiqilgan"}
                    </AttemptStatusBadge>
                    {attempt.timeExceeded !== null ? (
                      <AttemptStatusBadge tone={attempt.timeExceeded ? "amber" : "blue"}>
                        {attempt.timeExceeded ? "Vaqt tugagan" : "Vaqtida"}
                      </AttemptStatusBadge>
                    ) : null}
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-900">
                    <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                      Boshlangan vaqti
                    </p>
                    <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                      {formatDateTime(attempt.startedAt)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-900">
                    <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                      Tugagan vaqti
                    </p>
                    <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                      {formatDateTime(attempt.finishedAt)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-900">
                    <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                      Yaratilgan vaqti
                    </p>
                    <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                      {formatDateTime(attempt.createdAt)}
                    </p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};

export default AttemptDetailDrawer;

