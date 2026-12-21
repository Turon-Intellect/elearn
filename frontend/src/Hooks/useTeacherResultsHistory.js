import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import ResultsHistoryService from "../services/ResultsHistory.service.js";

export const DEFAULT_RESULTS_HISTORY_PARAMS = Object.freeze({
  source: "all",
  course_id: "",
  section_id: "",
  quiz_id: "",
  category_id: "",
  category_quiz_id: "",
  student_id: "",
  group_id: "",
  teacher_id: "",
});

export const cleanResultsHistoryParams = (params = {}) => {
  const nextParams = {};

  Object.entries(DEFAULT_RESULTS_HISTORY_PARAMS).forEach(([key, fallback]) => {
    const value = params[key];
    nextParams[key] =
      value === undefined || value === null || value === "" ? fallback : String(value);
  });

  if (!["all", "section", "category"].includes(nextParams.source)) {
    nextParams.source = "all";
  }

  return nextParams;
};

export const isDefaultResultsHistoryParams = (params = {}) => {
  const cleaned = cleanResultsHistoryParams(params);

  return Object.entries(DEFAULT_RESULTS_HISTORY_PARAMS).every(
    ([key, value]) => cleaned[key] === value,
  );
};

export const useResultsHistory = (scope, params, enabled = true) => {
  const normalizedScope = String(scope ?? "").trim().toLowerCase();
  const normalizedParams = useMemo(() => cleanResultsHistoryParams(params), [params]);

  return useQuery({
    queryKey: ["resultsHistory", normalizedScope, normalizedParams],
    enabled: enabled && Boolean(normalizedScope),
    placeholderData: (previousData) => previousData,
    queryFn: ({ signal }) =>
      ResultsHistoryService.getResultsHistory(normalizedScope, normalizedParams, signal),
  });
};

export const DEFAULT_TEACHER_RESULTS_HISTORY_PARAMS = DEFAULT_RESULTS_HISTORY_PARAMS;
export const cleanTeacherResultsHistoryParams = cleanResultsHistoryParams;
export const isDefaultTeacherResultsHistoryParams = isDefaultResultsHistoryParams;
export const useTeacherResultsHistory = (params, enabled = true) =>
  useResultsHistory("teacher", params, enabled);
