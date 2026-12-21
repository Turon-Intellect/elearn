import { useMemo } from "react";
import {
  AcademicCapIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

import {
  EMPTY_ARRAY,
  SCOPE_META,
  buildManagerFilterCatalog,
  buildStudentFilterCatalog,
  countActiveFilters,
  formatNumber,
  getAttemptSortValue,
  safeArray,
} from "./resultsHistoryUtils.js";

export default function useResultsHistoryState({
  filters,
  resultsQuery,
  scope,
  sourceData,
}) {
  const activeScope = resultsQuery.data?.scope ?? scope ?? "student";
  const scopeMeta = SCOPE_META[activeScope] ?? SCOPE_META.student;
  const isStudentScope = activeScope === "student";
  const isAdminScope = activeScope === "admin";
  const isManagerScope = !isStudentScope;

  const filterCatalog = useMemo(() => {
    return isStudentScope
      ? buildStudentFilterCatalog(sourceData)
      : buildManagerFilterCatalog(sourceData);
  }, [isStudentScope, sourceData]);

  const availableSections = useMemo(() => {
    return filterCatalog.sections.filter((section) => {
      if (filters.course_id && section.courseId !== String(filters.course_id)) return false;
      if (filters.category_id && section.categoryId !== String(filters.category_id)) return false;
      return true;
    });
  }, [filterCatalog.sections, filters.category_id, filters.course_id]);

  const availableStudents = useMemo(() => {
    if (!isManagerScope) return EMPTY_ARRAY;

    return filterCatalog.students.filter((student) => {
      if (filters.group_id && student.groupId !== String(filters.group_id)) return false;
      return true;
    });
  }, [filterCatalog.students, filters.group_id, isManagerScope]);

  const activeFilterCount = countActiveFilters(filters);

  const studentDerivedMetrics = useMemo(() => {
    if (!isStudentScope || !resultsQuery.data) {
      return { passedAttemptsCount: 0 };
    }

    const attempts = [];

    safeArray(resultsQuery.data.sectionResults).forEach((courseGroup) => {
      safeArray(courseGroup.sections).forEach((sectionGroup) => {
        attempts.push(...safeArray(sectionGroup.attempts));
      });
    });

    safeArray(resultsQuery.data.categoryResults).forEach((categoryGroup) => {
      safeArray(categoryGroup.quizzes).forEach((quizGroup) => {
        attempts.push(...safeArray(quizGroup.attempts));
      });
    });

    return {
      passedAttemptsCount: attempts.filter((attempt) => attempt.isPassed).length,
    };
  }, [isStudentScope, resultsQuery.data]);

  const summaryCards = useMemo(() => {
    const data = resultsQuery.data;
    const visibleItemsValue =
      filters.source === "section"
        ? data?.visibleSectionsCount ?? 0
        : filters.source === "category"
          ? data?.visibleQuizzesCount ?? 0
          : (data?.visibleSectionsCount ?? 0) + (data?.visibleQuizzesCount ?? 0);

    if (isStudentScope) {
      return [
        {
          label: "Kurs test urinishlari",
          value: formatNumber(data?.sectionAttemptsCount ?? 0),
          helper: "Kurs testlari bo'yicha ishlagan urinishlaringiz soni",
          compactHelper: "Kurs urinishlari",
          icon: ClipboardDocumentListIcon,
          tone: "blue",
        },
        {
          label: "Umumiy test urinishlari",
          value: formatNumber(data?.categoryAttemptsCount ?? 0),
          helper: "Kategoriya testlari bo'yicha ishlagan urinishlaringiz soni",
          compactHelper: "Kategoriya urinishlari",
          icon: ChartBarIcon,
          tone: "emerald",
        },
        {
          label: "Testdan o'tgan",
          value: formatNumber(studentDerivedMetrics.passedAttemptsCount),
          helper: "Joriy filtrlar ostida o'tilgan urinishlar soni",
          compactHelper: "O'tilgan urinishlar",
          icon: UserGroupIcon,
          tone: "amber",
        },
        {
          label: scopeMeta.visibleLabel,
          value: formatNumber(visibleItemsValue),
          helper:
            filters.source === "category"
              ? "Kategoriya blokida hozir ko'rinayotgan testlar soni"
              : filters.source === "section"
                ? "Bo'lim blokida hozir ko'rinayotgan bo'limlar soni"
                : "Joriy filterlarda ko'rinayotgan barcha test bloklari soni",
          compactHelper: "Ko'rinayotgan test bloklari",
          icon: AcademicCapIcon,
          tone: "violet",
        },
      ];
    }

    return [
      {
        label: "Bo'lim testi urinishlari",
        value: formatNumber(data?.sectionAttemptsCount ?? 0),
        helper: "Bo'lim testlari bo'yicha joriy ko'lamdagi urinishlar soni",
        compactHelper: "Bo'lim urinishlari",
        icon: ClipboardDocumentListIcon,
        tone: "blue",
      },
      {
        label: "Umumiy test urunishlari",
        value: formatNumber(data?.categoryAttemptsCount ?? 0),
        helper: "Kategoriya testlari bo'yicha joriy ko'lamdagi urinishlar soni",
        compactHelper: "Kategoriya urinishlari",
        icon: ChartBarIcon,
        tone: "emerald",
      },
      {
        label: "Foydalanuvchilar",
        value: formatNumber(data?.uniqueStudentCount ?? 0),
        helper: "Joriy filterlar ostida ko'rinayotgan noyob talabalar soni",
        compactHelper: "Ko'rinayotgan noyob talabalar",
        icon: UserGroupIcon,
        tone: "amber",
      },
      {
        label: scopeMeta.visibleLabel,
        value: formatNumber(visibleItemsValue),
        helper:
          filters.source === "category"
            ? "Kategoriya blokida hozir ko'rinayotgan testlar soni"
            : filters.source === "section"
              ? "Bo'lim blokida hozir ko'rinayotgan bo'limlar soni"
              : "Joriy filtrlarda ko'rinayotgan bo'lim va kategoriya bloklari soni",
        compactHelper: "Hozir ko'rinayotgan bloklar",
        icon: AcademicCapIcon,
        tone: "violet",
      },
    ];
  }, [
    filters.source,
    isStudentScope,
    resultsQuery.data,
    scopeMeta.visibleLabel,
    studentDerivedMetrics.passedAttemptsCount,
  ]);

  const hasVisibleData = useMemo(() => {
    return Boolean(
      (resultsQuery.data?.sectionResults?.length ?? 0) > 0 ||
        (resultsQuery.data?.categoryResults?.length ?? 0) > 0,
    );
  }, [resultsQuery.data]);

  const sortAttempts = (attempts) =>
    [...safeArray(attempts)].sort(
      (left, right) => getAttemptSortValue(right) - getAttemptSortValue(left),
    );

  return {
    activeFilterCount,
    activeScope,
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
  };
}
