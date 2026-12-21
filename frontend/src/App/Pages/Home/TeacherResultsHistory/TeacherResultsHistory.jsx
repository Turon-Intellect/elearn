import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  ArrowPathIcon,
  ChartBarIcon,
  ClockIcon,
  FunnelIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { getStoredAccessToken } from "../../../../services/Users.service.js";
import {
  DEFAULT_TEACHER_RESULTS_HISTORY_PARAMS,
  isDefaultTeacherResultsHistoryParams,
  useTeacherResultsHistory,
} from "../../../../Hooks/useTeacherResultsHistory.js";
import {
  canAccessTeacherResultsHistory,
  getStoredUser,
} from "../../../../utils/auth/currentUser.js";
import TeacherResultsHistoryAttemptDetailDrawer from "./TeacherResultsHistoryAttemptDetailDrawer.jsx";
import {
  AttemptStatusBadge,
  EmptyState,
  ErrorState,
  FilterField,
  ResultsHistorySkeleton,
  SummaryCard,
  selectClassName,
} from "../ResultsHistory/resultsHistoryShared.jsx";
import {
  TAB_ITEMS,
  formatNumber,
  getAttemptSortValue,
  safeArray,
} from "../ResultsHistory/resultsHistoryUtils.js";
import {
  CategoryResultsBlock,
  SectionResultsBlock,
} from "./teacherResultsHistoryBlocks.jsx";
import useTeacherResultsHistoryState from "./useTeacherResultsHistoryState.js";

export default function TeacherResultsHistory() {
  const [filters, setFilters] = useState(DEFAULT_TEACHER_RESULTS_HISTORY_PARAMS);
  const [attemptDetail, setAttemptDetail] = useState(null);
  const [catalogSnapshot, setCatalogSnapshot] = useState(null);

  const accessToken = getStoredAccessToken();
  const currentUser = getStoredUser();
  const canAccess = canAccessTeacherResultsHistory(currentUser);
  const resultsQuery = useTeacherResultsHistory(filters, canAccess);

  useEffect(() => {
    document.title = "O'qituvchi test natijalari";
  }, []);

  useEffect(() => {
    if (!resultsQuery.data) return;
    if (!isDefaultTeacherResultsHistoryParams(filters)) return;
    setCatalogSnapshot(resultsQuery.data);
  }, [filters, resultsQuery.data]);

  const sourceData = catalogSnapshot ?? resultsQuery.data;
  const {
    activeFilterCount,
    availableQuizzes,
    availableSections,
    availableStudents,
    filterCatalog,
    hasVisibleData,
    selectedQuizFilter,
    sortAttempts,
    summaryCards,
    visibleSummaryText,
  } = useTeacherResultsHistoryState({
    filters,
    resultsQuery,
    sourceData,
  });

  const openAttemptDetail = (studentEntry) => {
    setAttemptDetail({
      student: studentEntry.student,
      contextLabel: studentEntry.contextLabel,
      attempts: sortAttempts(studentEntry.attempts, getAttemptSortValue),
    });
  };

  const handleSourceChange = (value) => {
    setFilters((previous) => {
      if (value === "section") {
        return { ...previous, source: value, category_quiz_id: "" };
      }

      if (value === "category") {
        return {
          ...previous,
          source: value,
          course_id: "",
          section_id: "",
          quiz_id: "",
        };
      }

      return { ...previous, source: "all" };
    });
  };

  const handleQuizChange = (value) => {
    if (!value) {
      setFilters((previous) => ({ ...previous, quiz_id: "", category_quiz_id: "" }));
      return;
    }

    const [quizType, quizId] = value.split(":");
    setFilters((previous) => ({
      ...previous,
      quiz_id: quizType === "section" ? quizId : "",
      category_quiz_id: quizType === "category" ? quizId : "",
    }));
  };

  const isInitialLoading = resultsQuery.isLoading && !resultsQuery.data;

  if (!accessToken) return <Navigate to="/login" replace />;
  if (!currentUser) return <ResultsHistorySkeleton />;
  if (!canAccess) return <Navigate to="/dashboard" replace />;
  if (isInitialLoading) return <ResultsHistorySkeleton />;

  return (
    <>
      <div className="min-h-[calc(100vh-64px)] bg-transparent px-4 py-5 text-slate-950 transition-colors duration-300 dark:text-white sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1600px] space-y-6">
          <section className="overflow-hidden rounded-[2.2rem] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.16),_rgba(255,255,255,0.98)_58%)] p-6 shadow-[0_28px_90px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.18),_rgba(2,6,23,0.98)_58%)] sm:p-7">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/80 px-4 py-2 text-[11px] font-extrabold text-indigo-700 shadow-sm dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300">
                  <ChartBarIcon className="h-4 w-4" />
                  O'qituvchi tahlil oqimi
                </div>
                <h1 className="mt-5 text-4xl font-extrabold text-slate-950 dark:text-white sm:text-[2.7rem]">
                  O'qituvchi test natijalari
                </h1>
                <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-[15px]">
                  O'qituvchiga tegishli bo'lim va kategoriya test urinishlarini bitta
                  sahifada ko'ring, filtrlang va har bir talaba urinishini oynacha ichida
                  tahlil qiling.
                </p>
              </div>

              <div className="space-y-3 xl:text-right">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/85 px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200">
                  <ClockIcon className="h-4 w-4" />
                  {resultsQuery.isFetching ? "Yangilanmoqda" : "Jonli ma'lumot"}
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <p className="font-semibold text-slate-950 dark:text-white">
                    {activeFilterCount > 0
                      ? `${activeFilterCount} ta filtr faol`
                      : "Standart ko'rinish"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.label} {...card} />
            ))}
          </div>

          <section className="rounded-[2rem] border border-slate-200/80 bg-white/90 p-5 shadow-[0_28px_80px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950/78 sm:p-6">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap gap-3">
                  {TAB_ITEMS.map((tab) => {
                    const isActive = filters.source === tab.value;

                    return (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => handleSourceChange(tab.value)}
                        className={`rounded-[1.4rem] border px-4 py-3 text-left transition ${
                          isActive
                            ? "border-slate-950 bg-slate-950 text-white shadow-[0_18px_40px_rgba(15,23,42,0.22)] dark:border-white dark:bg-white dark:text-slate-950"
                            : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                        }`}
                      >
                        <p className="text-sm font-extrabold">{tab.label}</p>
                        <p
                          className={`mt-1 text-xs leading-5 ${
                            isActive
                              ? "text-white/80 dark:text-slate-600"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {tab.helper}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void resultsQuery.refetch()}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ArrowPathIcon className={`h-4 w-4 ${resultsQuery.isFetching ? "animate-spin" : ""}`} />
                    Yangilash
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_TEACHER_RESULTS_HISTORY_PARAMS)}
                    disabled={activeFilterCount === 0}
                    className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <XMarkIcon className="h-4 w-4" />
                    Filtrlarni tiklash
                  </button>
                </div>
              </div>

              <div className="rounded-[1.7rem] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-white dark:bg-white dark:text-slate-950">
                    <FunnelIcon className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                    Filtr paneli
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
                  <FilterField label="Kurs">
                    <select
                      value={filters.course_id}
                      onChange={(event) => setFilters((previous) => ({ ...previous, course_id: event.target.value, section_id: "", quiz_id: "" }))}
                      disabled={filters.source === "category"}
                      className={`${selectClassName} disabled:cursor-not-allowed disabled:opacity-55`}
                    >
                      <option value="">Barcha kurslar</option>
                      {filterCatalog.courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title}
                        </option>
                      ))}
                    </select>
                  </FilterField>

                  <FilterField label="Bo'lim">
                    <select
                      value={filters.section_id}
                      onChange={(event) => setFilters((previous) => ({ ...previous, section_id: event.target.value, quiz_id: "" }))}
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

                  <FilterField label="Kategoriya">
                    <select
                      value={filters.category_id}
                      onChange={(event) => setFilters((previous) => ({ ...previous, category_id: event.target.value, quiz_id: "", category_quiz_id: "" }))}
                      className={selectClassName}
                    >
                      <option value="">Barcha kategoriyalar</option>
                      {filterCatalog.categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.title}
                        </option>
                      ))}
                    </select>
                  </FilterField>

                  <FilterField label="Test">
                    <select
                      value={selectedQuizFilter}
                      onChange={(event) => handleQuizChange(event.target.value)}
                      className={selectClassName}
                    >
                      <option value="">Barcha testlar</option>
                      {availableQuizzes.map((quiz) => (
                        <option key={quiz.key} value={quiz.key}>
                          {filters.source === "all"
                            ? `${quiz.source === "section" ? "Bo'lim" : "Kategoriya"} - ${quiz.label}`
                            : quiz.label}
                        </option>
                      ))}
                    </select>
                  </FilterField>

                  <FilterField label="Guruh">
                    <select
                      value={filters.group_id}
                      onChange={(event) => setFilters((previous) => ({ ...previous, group_id: event.target.value, student_id: "" }))}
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

                  <FilterField label="Talaba">
                    <select
                      value={filters.student_id}
                      onChange={(event) => setFilters((previous) => ({ ...previous, student_id: event.target.value }))}
                      className={selectClassName}
                    >
                      <option value="">Barcha talabalar</option>
                      {availableStudents.map((student) => (
                        <option key={student.id} value={student.id}>
                          {student.fullName} {student.hemisId ? `(${student.hemisId})` : ""}
                        </option>
                      ))}
                    </select>
                  </FilterField>

                  <FilterField label="Ko'rinadigan">
                    <div className="flex h-[50px] items-center rounded-2xl border border-slate-200/80 bg-white/90 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200">
                      {visibleSummaryText}
                    </div>
                  </FilterField>
                </div>
              </div>
            </div>
          </section>

          {resultsQuery.isError && !hasVisibleData ? (
            <ErrorState
              title="O'qituvchi test natijalari yuklanmadi"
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
              description="O'qituvchi ko'lamida urinishlar hali topilmadi yoki filtrlar juda torayib ketgan. Filtrlarni tiklab qayta tekshiring."
              actionLabel={activeFilterCount > 0 ? "Filtrlarni tiklash" : "Yangilash"}
              onAction={
                activeFilterCount > 0
                  ? () => setFilters(DEFAULT_TEACHER_RESULTS_HISTORY_PARAMS)
                  : () => void resultsQuery.refetch()
              }
            />
          ) : (
            <div className="space-y-6">
              {(filters.source === "all" || filters.source === "section") && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                        Bo'lim oqimi
                      </p>
                      <h2 className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                        Kurs {"->"} Bo'lim {"->"} Talabalar
                      </h2>
                    </div>
                    <AttemptStatusBadge tone="blue">
                      {formatNumber(resultsQuery.data?.visibleSectionsCount ?? 0)} ta ko'rinadi
                    </AttemptStatusBadge>
                  </div>
                  <SectionResultsBlock
                    groups={safeArray(resultsQuery.data?.sectionResults)}
                    onOpenDetail={openAttemptDetail}
                  />
                </section>
              )}

              {(filters.source === "all" || filters.source === "category") && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                        Kategoriya oqimi
                      </p>
                      <h2 className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                        Kategoriya {"->"} Test {"->"} Talabalar
                      </h2>
                    </div>
                    <AttemptStatusBadge tone="green">
                      {formatNumber(resultsQuery.data?.visibleQuizzesCount ?? 0)} ta ko'rinadi
                    </AttemptStatusBadge>
                  </div>
                  <CategoryResultsBlock
                    groups={safeArray(resultsQuery.data?.categoryResults)}
                    onOpenDetail={openAttemptDetail}
                  />
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      <TeacherResultsHistoryAttemptDetailDrawer
        detail={attemptDetail}
        onClose={() => setAttemptDetail(null)}
      />
    </>
  );
}
