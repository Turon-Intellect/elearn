// @ts-check

export const cn = (...classes) => classes.filter(Boolean).join(" ");

export const safeText = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const normalized = String(value).trim();
  return normalized || fallback;
};

export const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const clamp = (value, min, max) => {
  return Math.min(Math.max(value, min), max);
};

export const formatNumber = (value) => {
  return new Intl.NumberFormat("uz-UZ").format(toNumber(value));
};

export const formatPercent = (value) => {
  const safeValue = toNumber(value);
  const compact = Number.isInteger(safeValue)
    ? safeValue.toString()
    : safeValue.toFixed(1).replace(/\.0$/, "");

  return `${compact}%`;
};

export const formatDateTime = (value) => {
  if (!value) return "Noma'lum";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Noma'lum";

  return new Intl.DateTimeFormat("uz-UZ", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const formatTimeLabel = (seconds) => {
  const safeSeconds = Math.max(0, Math.round(toNumber(seconds)));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;

  if (minutes === 0) {
    return `${remainder} soniya`;
  }

  return `${minutes}:${String(remainder).padStart(2, "0")}`;
};

export const normalizeGameCodeInput = (value) => {
  return String(value ?? "").replace(/\D/g, "").slice(0, 6);
};

export const formatRankLabel = (value) => {
  const rank = toNumber(value);

  if (rank <= 0) return "Topilmagan";
  if (rank === 1) return "1-o'rin";
  if (rank === 2) return "2-o'rin";
  if (rank === 3) return "3-o'rin";
  return `${rank}-o'rin`;
};

export const resolveLiveQuizMediaUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("data:")) return rawUrl;

  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
  if (!apiBase) return rawUrl;

  const normalizedPath = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
  return `${apiBase}${normalizedPath}`;
};

export const getLiveQuizStatusMeta = (status) => {
  const safeStatus = safeText(status, "lobby").toLowerCase();

  switch (safeStatus) {
    case "question":
      return {
        label: "Savol jarayoni",
        tone: "cyan",
      };
    case "leaderboard":
      return {
        label: "Reyting",
        tone: "amber",
      };
    case "finished":
      return {
        label: "Yakunlandi",
        tone: "emerald",
      };
    default:
      return {
        label: "Kutish xonasi",
        tone: "violet",
      };
  }
};
