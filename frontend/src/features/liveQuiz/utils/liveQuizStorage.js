// @ts-check

const HOST_CODE_PREFIX = "liveQuiz:hostCode:";
const JOIN_PROFILE_KEY = "liveQuiz:joinProfile";

const safeJsonParse = (value) => {
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const normalizeCode = (value) => String(value ?? "").replace(/\D/g, "").slice(0, 6);

const getHostStorageKey = (quizId) => `${HOST_CODE_PREFIX}${quizId}`;

export const getStoredHostCode = (quizId) => {
  return normalizeCode(localStorage.getItem(getHostStorageKey(quizId)));
};

export const setStoredHostCode = (quizId, code) => {
  const normalizedCode = normalizeCode(code);

  if (!normalizedCode) {
    localStorage.removeItem(getHostStorageKey(quizId));
    return;
  }

  localStorage.setItem(getHostStorageKey(quizId), normalizedCode);
};

export const clearStoredHostCode = (quizId) => {
  localStorage.removeItem(getHostStorageKey(quizId));
};

export const getStoredJoinProfile = () => {
  const parsed = safeJsonParse(sessionStorage.getItem(JOIN_PROFILE_KEY));

  if (!parsed) return null;

  return {
    code: normalizeCode(parsed.code),
    displayName: String(parsed.displayName ?? "").trim(),
  };
};

export const setStoredJoinProfile = ({ code, displayName }) => {
  sessionStorage.setItem(
    JOIN_PROFILE_KEY,
    JSON.stringify({
      code: normalizeCode(code),
      displayName: String(displayName ?? "").trim(),
    }),
  );
};

export const clearStoredJoinProfile = () => {
  sessionStorage.removeItem(JOIN_PROFILE_KEY);
};
