export const QUIZ_SESSION_KEY = "category_quiz_active_session_v1";

export const clearStoredSession = () => {
  try {
    localStorage.removeItem(QUIZ_SESSION_KEY);
  } catch {
    // localStorage bo'lmasa ham sahifa ishlashda davom etadi.
  }
};

export const clampPercent = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, Math.round(numericValue)));
};

export const normalizeList = (value) => {
  const raw = value?.results ?? value?.data?.results ?? value?.data ?? value ?? [];
  return Array.isArray(raw) ? raw : [];
};

export const formatDateTime = (value) => {
  if (!value) return "Mavjud emas";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Mavjud emas";
  return date.toLocaleString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const getTeacherName = (teacher) => {
  const first = teacher?.first_name || "";
  const last = teacher?.last_name || "";
  const full = `${first} ${last}`.trim();
  return full || "Noma'lum o'qituvchi";
};

export const getAccessModeLabel = (accessMode) => {
  if (accessMode === "selected") return "Tanlangan access";
  if (accessMode === "open") return "Ochiq access";
  return accessMode || "Noma'lum access";
};

export const getAvailabilityReason = (quiz) => {
  const now = Date.now();
  const availableFromMs = quiz?.available_from
    ? new Date(quiz.available_from).getTime()
    : NaN;
  const availableUntilMs = quiz?.available_until
    ? new Date(quiz.available_until).getTime()
    : NaN;

  if (Number.isFinite(availableFromMs) && now < availableFromMs) {
    return "Test hali ochilmagan.";
  }

  if (Number.isFinite(availableUntilMs) && now > availableUntilMs) {
    return "Test muddati tugagan.";
  }

  return null;
};

export const canStartQuizByUiRule = (quiz) => {
  if (!quiz || quiz.is_blocked) return false;

  const availabilityReason = getAvailabilityReason(quiz);
  if (availabilityReason) return false;

  if (quiz.access_mode === "selected") {
    const remainingAttempts = Number(quiz?.remaining_attempts);
    const attemptsOk = Number.isFinite(remainingAttempts)
      ? remainingAttempts > 0
      : true;

    return attemptsOk && Boolean(quiz?.can_start);
  }

  return true;
};

export const getStartBlockedReason = (quiz) => {
  if (!quiz) return "Bu testni hozir boshlash mumkin emas.";

  if (quiz.is_blocked) {
    return quiz?.blocked_reason || "Test global bloklangan.";
  }

  const availabilityReason = getAvailabilityReason(quiz);
  if (availabilityReason) return availabilityReason;

  if (quiz.access_mode === "selected") {
    const remainingAttempts = Number(quiz?.remaining_attempts);
    if (Number.isFinite(remainingAttempts) && remainingAttempts <= 0) {
      return "Urinish limiti tugagan.";
    }

    if (!quiz?.can_start) {
      return quiz?.blocked_reason || "Sizga bu test ruxsat etilmagan.";
    }
  }

  return quiz?.blocked_reason || "Bu testni hozir boshlash mumkin emas.";
};

export const extractErrorMessage = (error) => {
  const data = error?.response?.data;
  if (!data) return error?.message || "Noma'lum xatolik";

  if (typeof data.reason === "string" && data.reason.trim()) return data.reason;
  if (typeof data.detail === "string" && data.detail.trim()) return data.detail;

  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return String(data.non_field_errors[0]);
  }

  if (typeof data.message === "string" && data.message.trim()) return data.message;
  return error?.message || "Noma'lum xatolik";
};
