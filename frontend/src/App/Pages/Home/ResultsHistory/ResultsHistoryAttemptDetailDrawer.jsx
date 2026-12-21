import { useEffect } from "react";
import { ChevronDownIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { AttemptStatusBadge, EmptyState } from "./resultsHistoryShared.jsx";
import { AttemptEntryCard, DetailStudentCard } from "./resultsHistoryCards.jsx";
import { formatNumber } from "./resultsHistoryUtils.js";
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

  const isManagerGroupDetail = detail.mode === "section-group" || detail.mode === "category-group";
  const isStudentGroupDetail =
    detail.mode === "student-section-group" || detail.mode === "student-category-group";
  const isGroupDetail = isManagerGroupDetail || isStudentGroupDetail;
  const modalWidth = isGroupDetail ? "max-w-7xl" : "max-w-4xl";

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-3">
      <button
        type="button"
        aria-label="Urinish tafsilotlarini yopish"
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        className={`relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xl dark:border-slate-800 dark:bg-[#050b16] ${modalWidth}`}
      >
        <div className="border-b border-[#eef2f7] bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-950/95">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="block h-5 w-1 rounded-full bg-cyan-400" />
                <p className="text-base font-semibold text-gray-700 dark:text-slate-200">
                {detail.modalLabel ??
                  (isManagerGroupDetail
                    ? "Talabalar urinishlari"
                    : isStudentGroupDetail
                      ? "Urinishlar ko'rinishi"
                      : "Urinish tafsilotlari")}
                </p>
              </div>
              <h2 className="mt-2.5 text-2xl font-bold text-[#1f2937] dark:text-white">
                {detail.title ?? detail.student?.fullName}
              </h2>
              <p className="mt-1.5 text-sm leading-5 text-[#64748b] dark:text-slate-300">
                {detail.subtitle ?? detail.contextLabel}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#dbe3ee] bg-white text-slate-700 transition hover:bg-[#f3f4f6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {(isGroupDetail
              ? detail.metrics
              : [
                  { label: "Hemis ID", value: detail.student?.hemisId || "-" },
                  { label: "Guruh", value: detail.student?.group?.name || "Guruh yo'q" },
                  { label: "Urinishlar", value: formatNumber(detail.attempts?.length ?? 0) },
                ]
            ).map((metric) => (
              <div
                key={metric.label}
                className="rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/80"
              >
                <p className="text-[11px] font-semibold text-[#64748b] dark:text-slate-400">
                  {metric.label}
                </p>
                <p className="mt-1.5 text-base font-bold text-[#1f2937] dark:text-white">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="dashboard-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {isGroupDetail ? (
            detail.items.length === 0 ? (
              <EmptyState
              title={isManagerGroupDetail ? "Talabalar topilmadi" : "Urinishlar topilmadi"}
                description={
                  isManagerGroupDetail
                    ? "Tanlangan kurs yoki quiz bo'yicha student attemptlari topilmadi."
                    : "Tanlangan kurs yoki quiz bo'yicha attempt tafsilotlari topilmadi."
                }
              />
            ) : (
              <div className="space-y-3">
                {detail.items.map((item, itemIndex) => (
                  <details
                    key={item.id ?? `${item.title}-${itemIndex}`}
                    open
                    className="group/section rounded-xl border border-[#e5e7eb] bg-[#fbfcfe] dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <summary className="list-none cursor-pointer p-3 [&::-webkit-details-marker]:hidden">
                      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-start xl:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap gap-2">
                            <AttemptStatusBadge tone={item.badgeTone}>{item.badgeLabel}</AttemptStatusBadge>
                            {item.badges.map((badge) => (
                              <AttemptStatusBadge
                                key={`${item.id}-${badge.tone}-${badge.label}`}
                                tone={badge.tone}
                              >
                                {badge.label}
                              </AttemptStatusBadge>
                            ))}
                          </div>
                          <h3 className="mt-2 text-lg font-bold text-[#1f2937] dark:text-white">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-sm leading-5 text-[#64748b] dark:text-slate-300">
                            {item.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 self-start xl:self-center">
                          <div className="inline-flex items-center rounded-md bg-[#eef6ff] px-3 py-1.5 text-sm font-semibold text-[#3b82f6] dark:bg-blue-500/10 dark:text-blue-300">
                            {item.students
                              ? `${formatNumber(item.students.length)} student`
                              : `${formatNumber(item.attemptsCount ?? item.attempts?.length ?? 0)} attempt`}
                          </div>
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#dbe3ee] bg-white text-slate-700 transition group-open/section:rotate-180 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                            <ChevronDownIcon className="h-5 w-5" />
                          </div>
                        </div>
                      </div>

                      {item.stats?.length ? (
                        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                          {item.stats.map((metric) => (
                            <div
                              key={`${item.id}-${metric.label}`}
                              className="rounded-lg border border-[#eef2f7] bg-white px-2.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
                            >
                              <p className="text-[11px] font-semibold text-[#64748b] dark:text-slate-400">
                                {metric.label}
                              </p>
                              <p className="mt-1.5 text-sm font-bold text-[#1f2937] dark:text-white">
                                {metric.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </summary>

                    <div className={`border-t border-[#eef2f7] px-3 pb-3 pt-3 dark:border-slate-800 ${item.students ? "space-y-2.5" : "space-y-2.5"}`}>
                      {item.students ? (
                        item.students.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[#dbe3ee] bg-white px-4 py-6 text-center text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                            Bu blok uchun student attempts topilmadi
                          </div>
                        ) : (
                          item.students.map((studentEntry) => (
                            <DetailStudentCard
                              key={`${studentEntry.student.id || studentEntry.student.hemisId}-${studentEntry.latestAttemptAt}`}
                              studentEntry={studentEntry}
                            />
                          ))
                        )
                      ) : item.attempts?.length ? (
                        item.attempts.map((attempt, index) => (
                          <AttemptEntryCard
                            key={attempt.id ?? `${item.id || item.title || "attempt"}-${index}`}
                            attempt={attempt}
                          />
                        ))
                      ) : (
                        <div className="rounded-lg border border-dashed border-[#dbe3ee] bg-white px-4 py-6 text-center text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                          Bu blok uchun attemptlar topilmadi
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            )
          ) : detail.attempts.length === 0 ? (
            <EmptyState
              title="Urinishlar topilmadi"
              description="Tanlangan talaba uchun urinish tafsilotlari backenddan qaytmadi."
            />
          ) : (
            detail.attempts.map((attempt, index) => (
              <AttemptEntryCard
                key={attempt.id ?? `${detail.student.id || detail.student.hemisId || "attempt"}-${index}`}
                attempt={attempt}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default AttemptDetailDrawer;

