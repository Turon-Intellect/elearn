export const kursOptions = ["1-kurs", "2-kurs", "3-kurs", "4-kurs"];

export const resolveImageUrl = (rawImage) => {
  if (!rawImage || typeof rawImage !== "string") return null;

  if (/^https?:\/\//i.test(rawImage) || rawImage.startsWith("data:image")) {
    return rawImage;
  }

  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
  if (!apiBase) return rawImage;

  const normalizedPath = rawImage.startsWith("/") ? rawImage : `/${rawImage}`;
  return `${apiBase}${normalizedPath}`;
};

export const getStudentFullName = (student) =>
  [student?.first_name, student?.last_name].filter(Boolean).join(" ").trim() || "Talaba";

export const getStudentDisplayName = (student) =>
  [student?.first_name, student?.last_name, student?.third_name]
    .filter(Boolean)
    .join(" ")
    .trim() || "Talaba";

export const getStudentInitials = (student) =>
  `${student?.first_name?.[0] || ""}${student?.last_name?.[0] || ""}` || "t";

export const getGroupLabel = (groupValue) => {
  if (groupValue === null || groupValue === undefined || groupValue === "") {
    return "Noma'lum";
  }

  if (typeof groupValue === "object") {
    return String(groupValue.name ?? groupValue.title ?? groupValue.id ?? "Noma'lum");
  }

  return String(groupValue);
};

export const formatAvgMark = (avgMark) => {
  const parsed = Number.parseFloat(avgMark);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : "-";
};

export const extractBirthDay = (value) => {
  const rawValue = String(value ?? "").trim();
  if (!rawValue) return "";

  if (/^\d{1,2}$/.test(rawValue)) {
    const day = Number.parseInt(rawValue, 10);
    return day >= 1 && day <= 31 ? String(day) : "";
  }

  const isoMatch = rawValue.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const day = Number.parseInt(isoMatch[3], 10);
    return day >= 1 && day <= 31 ? String(day) : "";
  }

  const localMatch = rawValue.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (localMatch) {
    const day = Number.parseInt(localMatch[1], 10);
    return day >= 1 && day <= 31 ? String(day) : "";
  }

  return "";
};

export const getStudentVerifyId = (student, explicitId) => {
  const candidate = explicitId ?? student?.student_id ?? student?.id ?? null;

  if (candidate === null || candidate === undefined || candidate === "") {
    return null;
  }

  return String(candidate);
};

export const formatCountdown = (totalSeconds) => {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours} soat ${minutes} daqiqa ${remainingSeconds} soniya`;
  }

  if (minutes > 0) {
    return `${minutes} daqiqa ${remainingSeconds} soniya`;
  }

  return `${remainingSeconds} soniya`;
};
