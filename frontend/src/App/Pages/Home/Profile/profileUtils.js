const emptyValue = "Ma'lumot yo'q";

export const formatTeacherName = (teacher) => {
  const firstName = teacher?.first_name || "";
  const lastName = teacher?.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim();
  return fullName || "Noma'lum o'qituvchi";
};

export const getSafeText = (value) => {
  if (value === null || value === undefined || value === "") return emptyValue;
  return String(value);
};

export const getGroupPrefix = (group) => {
  if (group === null || group === undefined || group === "") return emptyValue;

  const textValue =
    typeof group === "object"
      ? String(group.name ?? group.title ?? group.id ?? "")
      : String(group);

  const startDigits = textValue.match(/^\d{3}/)?.[0];
  if (startDigits) return startDigits;

  const firstThreeDigits = (textValue.match(/\d/g) || []).join("").slice(0, 3);
  return firstThreeDigits || emptyValue;
};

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

export const createEmptyPlatformCredential = () => ({
  id: undefined,
  platform_name: "",
  platform_link: "",
  username: "",
  password: "",
});

export const getCourseVisualState = (course) => {
  const normalizedStatus = String(course?.course_status || "").toLowerCase();
  const progressPercent = Number(course?.progress_percent || 0);
  const isBlocked = Boolean(course?.is_blocked);
  const isCompleted = Boolean(course?.has_certificate);
  const isProgress =
    !isBlocked &&
    !isCompleted &&
    (normalizedStatus === "progress" || progressPercent > 0);

  return {
    isBlocked,
    isCompleted,
    isProgress,
    progressPercent: Math.max(0, Math.min(progressPercent, 100)),
  };
};
