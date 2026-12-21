import { useMemo } from "react";
import {
  AcademicCapIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

import {
  countActiveFilters,
  formatNumber,
  safeArray,
} from "../ResultsHistory/resultsHistoryUtils.js";
import { buildFilterCatalog } from "./teacherResultsHistoryUtils.js";

export default function useTeacherResultsHistoryState({ filters, resultsQuery, sourceData }) {
  const filterCatalog = useMemo(() => buildFilterCatalog(sourceData), [sourceData]);

  const availableSections = useMemo(() => {
    return filterCatalog.sections.filter((section) => {
      if (filters.course_id && section.courseId !== String(filters.course_id)) return false;
      if (filters.category_id && section.categoryId !== String(filters.category_id)) return false;
      return true;
    });
  }, [filterCatalog.sections, filters.category_id, filters.course_id]);

  const availableQuizzes = useMemo(() => {
    return filterCatalog.quizzes.filter((quiz) => {
      if (filters.source === "section" && quiz.source !== "section") return false;
      if (filters.source === "category" && quiz.source !== "category") return false;
      if (filters.course_id && quiz.courseId && quiz.courseId !== String(filters.course_id)) return false;
      if (filters.section_id && quiz.sectionId && quiz.sectionId !== String(filters.section_id)) return false;
      if (filters.category_id && quiz.categoryId && quiz.categoryId !== String(filters.category_id)) return false;
      return true;
    });
  }, [
    filterCatalog.quizzes,
    filters.category_id,
    filters.course_id,
    filters.section_id,
    filters.source,
  ]);

  const availableStudents = useMemo(() => {
    return filterCatalog.students.filter((student) => {
      if (filters.group_id && student.groupId !== String(filters.group_id)) return false;
      return true;
    });
  }, [filterCatalog.students, filters.group_id]);

  const selectedQuizFilter = filters.category_quiz_id
    ? `category:${filters.category_quiz_id}`
    : filters.quiz_id
      ? `section:${filters.quiz_id}`
      : "";

  const activeFilterCount = countActiveFilters(filters);

  const summaryCards = useMemo(() => {
    const data = resultsQuery.data;
    const visibleItemsLabel =
      filters.source === "section"
        ? "Ko'rinadigan bo'limlar"
        : filters.source === "category"
          ? "Ko'rinadigan testlar"
          : "Ko'rinadigan bloklar";
    const visibleItemsValue =
      filters.source === "section"
        ? data?.visibleSectionsCount ?? 0
        : filters.source === "category"
          ? data?.visibleQuizzesCount ?? 0
          : (data?.visibleSectionsCount ?? 0) + (data?.visibleQuizzesCount ?? 0);

    return [
      {
        label: "Bo'lim urinishlari",
        value: formatNumber(data?.sectionAttemptsCount ?? 0),
        helper: "Bo'lim testlari bo'yicha o'qituvchi ko'lamidagi urinishlar soni",
        icon: ClipboardDocumentListIcon,
        tone: "blue",
      },
      {
        label: "Kategoriya urinishlari",
        value: formatNumber(data?.categoryAttemptsCount ?? 0),
        helper: "Kategoriya testlari bo'yicha o'qituvchi ko'lamidagi urinishlar soni",
        icon: ChartBarIcon,
        tone: "emerald",
      },
      {
        label: "Noyob talabalar",
        value: formatNumber(data?.uniqueStudentCount ?? 0),
        helper: "Joriy filterlar ostida ko'rinayotgan noyob talabalar soni",
        icon: UserGroupIcon,
        tone: "amber",
      },
      {
        label: visibleItemsLabel,
        value: formatNumber(visibleItemsValue),
        helper:
          filters.source === "category"
            ? "Kategoriya blokida hozir ko'rinayotgan testlar soni"
            : filters.source === "section"
              ? "Bo'lim blokida hozir ko'rinayotgan bo'limlar soni"
              : "Joriy filtrlarda ko'rinayotgan bo'lim va kategoriya bloklari soni",
        icon: AcademicCapIcon,
        tone: "violet",
      },
    ];
  }, [filters.source, resultsQuery.data]);

  const hasVisibleData = useMemo(() => {
    return Boolean(
      (resultsQuery.data?.sectionResults?.length ?? 0) > 0 ||
        (resultsQuery.data?.categoryResults?.length ?? 0) > 0,
    );
  }, [resultsQuery.data]);

  const visibleSummaryText = resultsQuery.data
    ? `${formatNumber(resultsQuery.data.uniqueStudentCount)} talaba / ${formatNumber(
        (resultsQuery.data.sectionResults?.length ?? 0) +
          (resultsQuery.data.categoryResults?.length ?? 0),
      )} guruh`
    : "Ma'lumot yo'q";

  const sortAttempts = (attempts, getAttemptSortValue) =>
    [...safeArray(attempts)].sort(
      (left, right) => getAttemptSortValue(right) - getAttemptSortValue(left),
    );

  return {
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
  };
}
