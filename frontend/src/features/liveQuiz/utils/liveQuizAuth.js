// @ts-check

import { getStoredAccessToken } from "../../../services/Users.service.js";

const safeJsonParse = (value) => {
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export const getLiveQuizAccessToken = () => getStoredAccessToken();

export const hasLiveQuizAuth = () => Boolean(getLiveQuizAccessToken());

export const getStoredLiveQuizUser = () => {
  return safeJsonParse(localStorage.getItem("data")) ?? null;
};

export const getLiveQuizUserRole = (user = getStoredLiveQuizUser()) => {
  return String(user?.role ?? "").trim().toLowerCase();
};

export const canManageLiveQuiz = (user = getStoredLiveQuizUser()) => {
  const role = getLiveQuizUserRole(user);
  return role === "teacher" || role === "admin";
};

export const getLiveQuizUserDisplayName = (user = getStoredLiveQuizUser()) => {
  const fullName = [user?.first_name, user?.last_name, user?.third_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  return fullName || user?.username || user?.display_name || "Foydalanuvchi";
};
