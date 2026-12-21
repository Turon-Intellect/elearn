import axios from "axios";
import { getStoredAccessToken } from "./Users.service.js";
import { ensureApiBase } from "./apiBase.js";

const RESULTS_HISTORY_ENDPOINTS = Object.freeze({
  student: "/api/results-history/student/",
  teacher: "/api/results-history/teacher/",
  admin: "/api/results-history/admin/",
});

const VALID_SOURCES = new Set(["all", "section", "category"]);
const VALID_SCOPES = new Set(Object.keys(RESULTS_HISTORY_ENDPOINTS));

const EMPTY_ARRAY = [];

const safeArray = (value) => (Array.isArray(value) ? value : EMPTY_ARRAY);

const toText = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  return String(value);
};

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toOptionalId = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const buildFullName = (...parts) => {
  const fullName = parts.filter(Boolean).join(" ").trim();
  return fullName || "Noma'lum foydalanuvchi";
};

const getAttemptSortValue = (attempt) => {
  const stamp =
    Date.parse(attempt?.finishedAt || "") ||
    Date.parse(attempt?.createdAt || "") ||
    Date.parse(attempt?.startedAt || "") ||
    0;

  return Number.isFinite(stamp) ? stamp : 0;
};

const resolveResultsHistoryScope = (scope) => {
  const normalizedScope = String(scope ?? "").trim().toLowerCase();
  return VALID_SCOPES.has(normalizedScope) ? normalizedScope : "teacher";
};

const normalizeTeacher = (teacher) => ({
  id: toOptionalId(teacher?.id),
  hemisId: toText(teacher?.hemis_id, ""),
  firstName: toText(teacher?.first_name, ""),
  lastName: toText(teacher?.last_name, ""),
  fullName: buildFullName(teacher?.first_name, teacher?.last_name),
});

const normalizeStudent = (student) => ({
  id: toOptionalId(student?.id),
  hemisId: toText(student?.hemis_id, ""),
  firstName: toText(student?.first_name, ""),
  lastName: toText(student?.last_name, ""),
  fullName: buildFullName(student?.first_name, student?.last_name),
  group: {
    id: toOptionalId(student?.group?.id),
    name: toText(student?.group?.name, "Guruh biriktirilmagan"),
  },
});

const normalizeAttempt = (attempt) => ({
  id: toOptionalId(attempt?.id),
  totalQuestions: toNumber(attempt?.total_questions),
  correctAnswers: toNumber(attempt?.correct_answers),
  percent: toNumber(attempt?.percent),
  isPassed: Boolean(attempt?.is_passed),
  timeExceeded:
    attempt?.time_exceeded === null || attempt?.time_exceeded === undefined
      ? null
      : Boolean(attempt?.time_exceeded),
  startedAt: toText(attempt?.started_at, ""),
  finishedAt: toText(attempt?.finished_at, ""),
  createdAt: toText(attempt?.created_at, ""),
});

const sortAttemptsNewestFirst = (attempts) => {
  return safeArray(attempts)
    .map(normalizeAttempt)
    .sort((left, right) => getAttemptSortValue(right) - getAttemptSortValue(left));
};

const normalizeStudentResult = (entry) => ({
  student: normalizeStudent(entry?.student),
  attemptsCount: toNumber(entry?.attempts_count),
  bestPercent: toNumber(entry?.best_percent),
  latestAttemptAt: toText(entry?.latest_attempt_at, ""),
  attempts: sortAttemptsNewestFirst(entry?.attempts),
});

const normalizeManagerSectionGroup = (group) => ({
  course: {
    id: toOptionalId(group?.course?.id),
    title: toText(group?.course?.title, "Nomsiz kurs"),
    teachers: safeArray(group?.course?.teachers).map(normalizeTeacher),
  },
  category: {
    id: toOptionalId(group?.category?.id),
    title: toText(group?.category?.title, "Kategoriya ko'rsatilmagan"),
  },
  studentsCount: toNumber(group?.students_count),
  attemptsCount: toNumber(group?.attempts_count),
  sections: safeArray(group?.sections).map((sectionItem) => ({
    section: {
      id: toOptionalId(sectionItem?.section?.id),
      title: toText(sectionItem?.section?.title, "Nomsiz bo'lim"),
      order:
        sectionItem?.section?.order === null || sectionItem?.section?.order === undefined
          ? null
          : toNumber(sectionItem?.section?.order),
    },
    quiz: {
      id: toOptionalId(sectionItem?.quiz?.id),
      passPercent: toNumber(sectionItem?.quiz?.pass_percent),
      timeLimitMinutes: toNumber(sectionItem?.quiz?.time_limit),
      questionsCount: toNumber(sectionItem?.quiz?.questions_count),
    },
    studentsCount: toNumber(sectionItem?.students_count),
    attemptsCount: toNumber(sectionItem?.attempts_count),
    students: safeArray(sectionItem?.students).map(normalizeStudentResult),
  })),
});

const normalizeManagerCategoryGroup = (group) => ({
  category: {
    id: toOptionalId(group?.category?.id),
    title: toText(group?.category?.title, "Kategoriya ko'rsatilmagan"),
  },
  studentsCount: toNumber(group?.students_count),
  attemptsCount: toNumber(group?.attempts_count),
  quizzes: safeArray(group?.quizzes).map((quizItem) => ({
    quiz: {
      id: toOptionalId(quizItem?.quiz?.id),
      title: toText(quizItem?.quiz?.title, "Nomsiz category test"),
      passPercent: toNumber(quizItem?.quiz?.pass_percent),
      timeLimitMinutes: toNumber(quizItem?.quiz?.time_limit_minutes),
      questionsCount: toNumber(quizItem?.quiz?.questions_count),
      teacher: normalizeTeacher(quizItem?.quiz?.teacher),
    },
    studentsCount: toNumber(quizItem?.students_count),
    attemptsCount: toNumber(quizItem?.attempts_count),
    students: safeArray(quizItem?.students).map(normalizeStudentResult),
  })),
});

const normalizeStudentSectionGroup = (group) => ({
  course: {
    id: toOptionalId(group?.course?.id),
    title: toText(group?.course?.title, "Nomsiz kurs"),
    teachers: safeArray(group?.course?.teachers).map(normalizeTeacher),
  },
  category: {
    id: toOptionalId(group?.category?.id),
    title: toText(group?.category?.title, "Kategoriya ko'rsatilmagan"),
  },
  attemptsCount: toNumber(group?.attempts_count),
  sections: safeArray(group?.sections).map((sectionItem) => ({
    section: {
      id: toOptionalId(sectionItem?.section?.id),
      title: toText(sectionItem?.section?.title, "Nomsiz bo'lim"),
      order:
        sectionItem?.section?.order === null || sectionItem?.section?.order === undefined
          ? null
          : toNumber(sectionItem?.section?.order),
    },
    quiz: {
      id: toOptionalId(sectionItem?.quiz?.id),
      passPercent: toNumber(sectionItem?.quiz?.pass_percent),
      timeLimitMinutes: toNumber(sectionItem?.quiz?.time_limit),
      questionsCount: toNumber(sectionItem?.quiz?.questions_count),
    },
    attemptsCount: toNumber(sectionItem?.attempts_count),
    bestPercent: toNumber(sectionItem?.best_percent),
    latestAttemptAt: toText(sectionItem?.latest_attempt_at, ""),
    attempts: sortAttemptsNewestFirst(sectionItem?.attempts),
  })),
});

const normalizeStudentCategoryGroup = (group) => ({
  category: {
    id: toOptionalId(group?.category?.id),
    title: toText(group?.category?.title, "Kategoriya ko'rsatilmagan"),
  },
  attemptsCount: toNumber(group?.attempts_count),
  quizzes: safeArray(group?.quizzes).map((quizItem) => ({
    quiz: {
      id: toOptionalId(quizItem?.quiz?.id),
      title: toText(quizItem?.quiz?.title, "Nomsiz category test"),
      passPercent: toNumber(quizItem?.quiz?.pass_percent),
      timeLimitMinutes: toNumber(quizItem?.quiz?.time_limit_minutes),
      questionsCount: toNumber(quizItem?.quiz?.questions_count),
      teacher: normalizeTeacher(quizItem?.quiz?.teacher),
    },
    attemptsCount: toNumber(quizItem?.attempts_count),
    bestPercent: toNumber(quizItem?.best_percent),
    latestAttemptAt: toText(quizItem?.latest_attempt_at, ""),
    attempts: sortAttemptsNewestFirst(quizItem?.attempts),
  })),
});

const getStudentSetKey = (student) => {
  return String(
    student?.student?.id ??
      student?.student?.hemisId ??
      `${student?.student?.fullName}-${student?.student?.group?.name}`,
  );
};

const normalizeManagerResultsHistoryResponse = (payload, scope) => {
  const sectionResults = safeArray(payload?.section_results).map(normalizeManagerSectionGroup);
  const categoryResults = safeArray(payload?.category_results).map(normalizeManagerCategoryGroup);

  const uniqueStudentKeys = new Set();

  sectionResults.forEach((courseGroup) => {
    courseGroup.sections.forEach((sectionGroup) => {
      sectionGroup.students.forEach((studentEntry) => {
        uniqueStudentKeys.add(getStudentSetKey(studentEntry));
      });
    });
  });

  categoryResults.forEach((categoryGroup) => {
    categoryGroup.quizzes.forEach((quizGroup) => {
      quizGroup.students.forEach((studentEntry) => {
        uniqueStudentKeys.add(getStudentSetKey(studentEntry));
      });
    });
  });

  return {
    scope,
    mode: "manager",
    filters: payload?.filters && typeof payload.filters === "object" ? payload.filters : {},
    sectionAttemptsCount: toNumber(payload?.section_attempts_count),
    categoryAttemptsCount: toNumber(payload?.category_attempts_count),
    uniqueStudentCount: uniqueStudentKeys.size,
    visibleSectionsCount: sectionResults.reduce(
      (total, courseGroup) => total + courseGroup.sections.length,
      0,
    ),
    visibleQuizzesCount: categoryResults.reduce(
      (total, categoryGroup) => total + categoryGroup.quizzes.length,
      0,
    ),
    sectionResults,
    categoryResults,
  };
};

const normalizeStudentResultsHistoryResponse = (payload, scope) => {
  const sectionResults = safeArray(payload?.section_results).map(normalizeStudentSectionGroup);
  const categoryResults = safeArray(payload?.category_results).map(normalizeStudentCategoryGroup);

  return {
    scope,
    mode: "student",
    filters: payload?.filters && typeof payload.filters === "object" ? payload.filters : {},
    sectionAttemptsCount: toNumber(payload?.section_attempts_count),
    categoryAttemptsCount: toNumber(payload?.category_attempts_count),
    uniqueStudentCount: 1,
    visibleSectionsCount: sectionResults.reduce(
      (total, courseGroup) => total + courseGroup.sections.length,
      0,
    ),
    visibleQuizzesCount: categoryResults.reduce(
      (total, categoryGroup) => total + categoryGroup.quizzes.length,
      0,
    ),
    sectionResults,
    categoryResults,
  };
};

export const normalizeResultsHistoryResponse = (payload, requestedScope) => {
  const scope = resolveResultsHistoryScope(payload?.scope ?? requestedScope);

  if (scope === "student") {
    return normalizeStudentResultsHistoryResponse(payload, scope);
  }

  return normalizeManagerResultsHistoryResponse(payload, scope);
};

class ResultsHistoryService {
  async getResultsHistory(scope, params = {}, signal) {
    const resolvedScope = resolveResultsHistoryScope(scope);
    const apiBase = ensureApiBase();
    const accessToken = getStoredAccessToken();

    if (!accessToken) {
      throw new Error("Token topilmadi.");
    }

    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      if (key === "source" && !VALID_SOURCES.has(String(value))) return;
      query.set(key, String(value));
    });

    const response = await axios.get(
      `${apiBase}${RESULTS_HISTORY_ENDPOINTS[resolvedScope]}${query.toString() ? `?${query.toString()}` : ""}`,
      {
        signal,
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );

    return normalizeResultsHistoryResponse(response.data, resolvedScope);
  }

  async getTeacherResultsHistory(params = {}, signal) {
    return this.getResultsHistory("teacher", params, signal);
  }
}

export default new ResultsHistoryService();
