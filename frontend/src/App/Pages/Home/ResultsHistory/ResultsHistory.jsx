import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  ArrowPathIcon,
  ClockIcon,
  FunnelIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { getStoredAccessToken } from "../../../../services/Users.service.js";
import {
  DEFAULT_RESULTS_HISTORY_PARAMS,
  isDefaultResultsHistoryParams,
  useResultsHistory,
} from "../../../../Hooks/useTeacherResultsHistory.js";
import {
  canAccessResultsHistory,
  getResultsHistoryScope,
  getStoredUser,
} from "../../../../utils/auth/currentUser.js";
import ResultsHistoryAttemptDetailDrawer from "./ResultsHistoryAttemptDetailDrawer.jsx";
import {
  EmptyState,
  ErrorState,
  FilterField,
  ResultsHistorySkeleton,
  SummaryCard,
  selectClassName,
} from "./resultsHistoryShared.jsx";
import {
  ManagerCategoryResultsBlock,
  ManagerSectionResultsBlock,
  StudentCategoryResultsBlock,
  StudentSectionResultsBlock,
} from "./resultsHistoryBlocks.jsx";
import { TAB_ITEMS, safeArray } from "./resultsHistoryUtils.js";
import useResultsHistoryState from "./useResultsHistoryState.js";

export default function ResultsHistory() {
  const [filters, setFilters] = useState(DEFAULT_RESULTS_HISTORY_PARAMS);
  const [attemptDetail, setAttemptDetail] = useState(null);
  const [catalogSnapshot, setCatalogSnapshot] = useState(null);

  const accessToken = getStoredAccessToken();
  const currentUser = getStoredUser();
  const scope = getResultsHistoryScope(currentUser);
  const canAccess = canAccessResultsHistory(currentUser);
  const resultsQuery = useResultsHistory(scope, filters, canAccess);

  useEffect(() => {
    setCatalogSnapshot(null);
  }, [scope]);

  useEffect(() => {
    if (!resultsQuery.data) return;
    if (!isDefaultResultsHistoryParams(filters)) return;
    setCatalogSnapshot(resultsQuery.data);
  }, [filters, resultsQuery.data]);

  const sourceData = catalogSnapshot ?? resultsQuery.data;
  const {
    activeFilterCount,
    availableSections,
    availableStudents,
    filterCatalog,
    hasVisibleData,
    isAdminScope,
    isManagerScope,
    isStudentScope,
    scopeMeta,
    sortAttempts,
    summaryCards,
  } = useResultsHistoryState({
    filters,
    resultsQuery,
    scope,
    sourceData,
  });

  useEffect(() => {
    document.title = scopeMeta.title;
  }, [scopeMeta.title]);

  const openAttemptDetail = (detail) => {
    if (detail?.student && !detail?.mode) {
      setAttemptDetail({
        student: detail.student,
        contextLabel: detail.contextLabel,
        attempts: sortAttempts(detail.attempts),
      });
      return;
    }

    setAttemptDetail(detail);
  };

  const handleSourceChange = (value) => {
    setFilters((previous) => {
      if (value === "section") {
        return { ...previous, source: value, quiz_id: "", category_quiz_id: "" };
      }

      if (value === "category") {
        return {
          ...previous,
          source: value,
          course_id: "",
          section_id: "",
          quiz_id: "",
          category_quiz_id: "",
        };
      }

      return { ...previous, source: "all", quiz_id: "", category_quiz_id: "" };
    });
  };

  const isInitialLoading = resultsQuery.isLoading && !resultsQuery.data;

  if (!accessToken) return <Navigate to="/login" replace />;
  if (!currentUser) return <ResultsHistorySkeleton />;
  if (!canAccess || !scope) return <Navigate to="/dashboard" replace />;
  if (isInitialLoading) return <ResultsHistorySkeleton />;

  return (
    <>
      <div className="min-h-[calc(100vh-64px)] bg-transparent px-4 py-3 text-slate-950 transition-colors duration-300 dark:text-white sm:px-5 lg:px-6">
        <div className="mx-auto w-full max-w-[1600px] space-y-4">
          {!isAdminScope ? (
            <section className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="block h-5 w-1 rounded-full bg-cyan-400" />
                    <p className="text-base font-semibold text-gray-700 dark:text-slate-200">
                      {scopeMeta.title}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="block h-5 w-1 rounded-full bg-cyan-400" />
                <p className="text-base font-semibold text-gray-700 dark:text-slate-200">
                  {scopeMeta.title}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-md bg-[#eef6ff] px-3 py-1.5 text-[11px] font-semibold text-[#3b82f6] dark:bg-blue-500/10 dark:text-blue-300">
                <ClockIcon className="h-4 w-4" />
                {resultsQuery.isFetching ? "Yangilanmoqda" : "Jonli ma'lumot"}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.label} {...card} compact={isAdminScope} />
            ))}
          </div>

          <section className="rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-col gap-2.5 xl:flex-row xl:items-end">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 xl:mb-[2px]">
                    <FunnelIcon className="h-5 w-5" />
                  </div>

                  <div
                    className={`flex-1 ${
                      !isAdminScope
                        ? isManagerScope
                          ? "grid gap-3 md:grid-cols-2 xl:grid-cols-5"
                          : "grid gap-3 md:grid-cols-2 xl:grid-cols-3"
                        : isManagerScope
                          ? "grid gap-3 md:grid-cols-2 xl:grid-cols-4"
                          : "grid gap-3 md:grid-cols-2"
                    }`}
                  >
                    {!isAdminScope ? (
                      <FilterField label="Ko'rinish">
                        <select
                          value={filters.source}
                          onChange={(event) => handleSourceChange(event.target.value)}
                          className={selectClassName}
                        >
                          {TAB_ITEMS.map((tab) => (
                            <option key={tab.value} value={tab.value}>
                              {tab.label}
                            </option>
                          ))}
                        </select>
                      </FilterField>
                    ) : null}

                    <FilterField label="Bo'lim">
                      <select
                        value={filters.section_id}
                        onChange={(event) =>
                          setFilters((previous) => ({
                            ...previous,
                            section_id: event.target.value,
                            quiz_id: "",
                            category_quiz_id: "",
                          }))
                        }
                        disabled={filters.source === "category"}
                        className={`${selectClassName} disabled:cursor-not-allowed disabled:opacity-55`}
                      >
                        <option value="">Barcha bo'limlar</option>
                        {availableSections.map((section) => (
                          <option key={section.id} value={section.id}>
                            {section.order !== null && section.order !== undefined
                              ? `${section.order}. ${section.title}`
                              : section.title}
                          </option>
                        ))}
                      </select>
                    </FilterField>

                    <FilterField label="Kafedra">
                      <select
                        value={filters.category_id}
                        onChange={(event) =>
                          setFilters((previous) => ({
                            ...previous,
                            category_id: event.target.value,
                            quiz_id: "",
                            category_quiz_id: "",
                          }))
                        }
                        className={selectClassName}
                      >
                        <option value="">Barcha kafedralar</option>
                        {filterCatalog.categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.title}
                          </option>
                        ))}
                      </select>
                    </FilterField>

                    {isManagerScope ? (
                      <FilterField label="Guruh">
                        <select
                          value={filters.group_id}
                          onChange={(event) =>
                            setFilters((previous) => ({
                              ...previous,
                              group_id: event.target.value,
                              student_id: "",
                            }))
                          }
                          className={selectClassName}
                        >
                          <option value="">Barcha guruhlar</option>
                          {filterCatalog.groups.map((group) => (
                            <option key={group.id} value={group.id}>
                              {group.name}
                            </option>
                          ))}
                        </select>
                      </FilterField>
                    ) : null}

                    {isManagerScope ? (
                      <FilterField label="Kursant">
                        <select
                          value={filters.student_id}
                          onChange={(event) =>
                            setFilters((previous) => ({
                              ...previous,
                              student_id: event.target.value,
                            }))
                          }
                          className={selectClassName}
                        >
                          <option value="">Barcha kursantlar</option>
                          {availableStudents.map((student) => (
                            <option key={student.id} value={student.id}>
                              {student.fullName} {student.hemisId ? `(${student.hemisId})` : ""}
                            </option>
                          ))}
                        </select>
                      </FilterField>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2.5 border-t border-[#eef2f7] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void resultsQuery.refetch()}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#dbe3ee] bg-white px-4 py-2.5 text-sm font-semibold text-[#475569] transition hover:bg-[#fafbfd] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowPathIcon className={`h-4 w-4 ${resultsQuery.isFetching ? "animate-spin" : ""}`} />
                  Yangilash
                </button>

                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_RESULTS_HISTORY_PARAMS)}
                  disabled={activeFilterCount === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <XMarkIcon className="h-4 w-4" />
                  Filtrlarni tiklash
                </button>
              </div>
            </div>
          </section>

          {resultsQuery.isError && !hasVisibleData ? (
            <ErrorState
              title={scopeMeta.errorTitle}
              description={
                resultsQuery.error?.response?.data?.detail ||
                resultsQuery.error?.message ||
                "Endpointdan ma'lumot olishda xatolik yuz berdi."
              }
              onRetry={() => void resultsQuery.refetch()}
            />
          ) : !hasVisibleData ? (
            <EmptyState
              title="Hozircha natijalar yo'q"
              description={`${scopeMeta.emptyDescription} Filtrlarni tiklab qayta tekshiring.`}
              actionLabel={activeFilterCount > 0 ? "Filtrlarni tiklash" : "Yangilash"}
              onAction={
                activeFilterCount > 0
                  ? () => setFilters(DEFAULT_RESULTS_HISTORY_PARAMS)
                  : () => void resultsQuery.refetch()
              }
            />
          ) : (
            <div className="space-y-4">
              {(filters.source === "all" || filters.source === "section") && (
                <section className="space-y-3">
                  <div>
                    <h2 className="mt-2 text-2xl font-bold text-[#0f172a] dark:text-white sm:text-[2rem]">
                      Kurs test urinishlari
                    </h2>
                  </div>

                  {isStudentScope ? (
                    <StudentSectionResultsBlock
                      groups={safeArray(resultsQuery.data?.sectionResults)}
                      onOpenDetail={openAttemptDetail}
                    />
                  ) : (
                    <ManagerSectionResultsBlock
                      groups={safeArray(resultsQuery.data?.sectionResults)}
                      onOpenDetail={openAttemptDetail}
                    />
                  )}
                </section>
              )}

              {(filters.source === "all" || filters.source === "category") && (
                <section className="space-y-3">
                  <div>
                    
                    <h2 className="mt-2 text-2xl font-bold text-[#0f172a] dark:text-white sm:text-[2rem]">
                      Umumiy test urinishlari
                    </h2>
                  </div>

                  {isStudentScope ? (
                    <StudentCategoryResultsBlock
                      groups={safeArray(resultsQuery.data?.categoryResults)}
                      onOpenDetail={openAttemptDetail}
                    />
                  ) : (
                    <ManagerCategoryResultsBlock
                      groups={safeArray(resultsQuery.data?.categoryResults)}
                      onOpenDetail={openAttemptDetail}
                    />
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      <ResultsHistoryAttemptDetailDrawer
        detail={attemptDetail}
        onClose={() => setAttemptDetail(null)}
      />
    </>
  );
}
