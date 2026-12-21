import { ROLE_DISTRIBUTION_META } from "./dashboardConstants";

export const cn = (...classes) => classes.filter(Boolean).join(" ");

export const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatNumber = (value) => new Intl.NumberFormat("uz-UZ").format(toNumber(value));

export const formatPercent = (value) => {
  const safeValue = toNumber(value);
  const formatted = Number.isInteger(safeValue)
    ? safeValue.toString()
    : safeValue.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
  return `${formatted}%`;
};

export const formatScore = (value, max = 5) => `${toNumber(value).toFixed(2).replace(/\.00$/, "")} / ${max}`;

export const formatDecimalMetric = (value, decimals = 0) => {
  const safeValue = toNumber(value);

  if (decimals <= 0) {
    return Math.round(safeValue).toString();
  }

  return safeValue.toFixed(decimals).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
};

export const parseFormattedInteger = (value) => {
  const normalized = String(value ?? "").replace(/[^\d-]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const parseFormattedDecimal = (value) => {
  const normalized = String(value ?? "")
    .replace(/\s+/g, "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const getDisplayedDecimalPlaces = (value) => {
  const match = String(value ?? "").replace(",", ".").match(/\.(\d+)/);
  return match ? Math.min(match[1].length, 2) : 0;
};

export const getAnimatedMetricConfig = (value) => {
  if (typeof value === "number") {
    return {
      kind: "number",
      target: value,
      text: formatNumber(value),
    };
  }

  const safeValue = String(value ?? "").trim();

  if (!safeValue) {
    return {
      kind: "text",
      text: "0",
    };
  }

  const scoreMatch = safeValue.match(/^([\d\s.,-]+)\s*\/\s*([\d\s.,-]+)$/);

  if (scoreMatch) {
    return {
      kind: "score",
      target: parseFormattedDecimal(scoreMatch[1]),
      decimals: getDisplayedDecimalPlaces(scoreMatch[1]),
      suffix: ` / ${scoreMatch[2].trim()}`,
      text: safeValue,
    };
  }

  if (safeValue.endsWith("%")) {
    return {
      kind: "percent",
      target: parseFormattedDecimal(safeValue),
      decimals: getDisplayedDecimalPlaces(safeValue),
      text: safeValue,
    };
  }

  if (/x$/i.test(safeValue)) {
    return {
      kind: "ratio",
      target: parseFormattedDecimal(safeValue),
      decimals: getDisplayedDecimalPlaces(safeValue),
      suffix: safeValue.slice(-1),
      text: safeValue,
    };
  }

  if (/^[\d\s.,-]+$/.test(safeValue)) {
    return {
      kind: "number",
      target: parseFormattedInteger(safeValue),
      text: safeValue,
    };
  }

  return {
    kind: "text",
    text: safeValue,
  };
};

export const renderAnimatedMetricValue = (config, currentValue) => {
  switch (config.kind) {
    case "number":
      return formatNumber(Math.round(currentValue));
    case "percent":
      return `${formatDecimalMetric(currentValue, config.decimals)}%`;
    case "score":
      return `${formatDecimalMetric(currentValue, config.decimals)}${config.suffix}`;
    case "ratio":
      return `${formatDecimalMetric(currentValue, config.decimals)}${config.suffix}`;
    default:
      return config.text;
  }
};

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("data")) ?? null;
  } catch {
    return null;
  }
};

export const normalizeRole = (role) => {
  const safeRole = String(role ?? "").toLowerCase();
  return ROLE_DISTRIBUTION_META[safeRole] ? safeRole : "";
};

export const buildAdminHeroSidebarCards = (content = {}, globalResults = {}) => [
  {
    key: "categories",
    label: "Kategoriyalar",
    value: formatNumber(content.categories),
  },
  {
    key: "courses",
    label: "Kurslar",
    value: formatNumber(content.courses),
  },
  {
    key: "videos",
    label: "Videolar",
    value: formatNumber(content.videos),
  },
  {
    key: "section_pass",
    label: "Bo'lim o'tishi",
    value: formatPercent(globalResults?.section_quiz?.pass_rate),
  },
  {
    key: "category_pass",
    label: "Kategoriya o'tishi",
    value: formatPercent(globalResults?.category_quiz?.pass_rate),
  },
  {
    key: "completion",
    label: "Yakunlash",
    value: formatPercent(globalResults?.course_completion_rate),
  },
];

export const buildPlatformRoleBreakdown = (platform) => {
  const totalUsers = toNumber(platform?.total_users);
  const teacher = toNumber(platform?.roles?.teacher);
  const student = toNumber(platform?.roles?.student);
  const admin = toNumber(platform?.roles?.admin);
  const active30d = Math.min(toNumber(platform?.active_30d), totalUsers || Number.MAX_SAFE_INTEGER);
  const active7d = Math.min(toNumber(platform?.active_7d), totalUsers || Number.MAX_SAFE_INTEGER);
  const other = Math.max(totalUsers - teacher - student - admin, 0);

  const rawSegments = [
    { key: "teacher", value: teacher },
    { key: "student", value: student },
    { key: "admin", value: admin },
    { key: "other", value: other },
  ];

  const segments = rawSegments
    .filter((item) => item.value > 0)
    .map((item) => ({
      ...ROLE_DISTRIBUTION_META[item.key],
      key: item.key,
      value: item.value,
      percent: totalUsers > 0 ? (item.value / totalUsers) * 100 : 0,
    }));

  return {
    totalUsers,
    active30d: Number.isFinite(active30d) ? active30d : 0,
    active7d: Number.isFinite(active7d) ? active7d : 0,
    active30Percent: totalUsers > 0 ? (active30d / totalUsers) * 100 : 0,
    active7Percent: totalUsers > 0 ? (active7d / totalUsers) * 100 : 0,
    segments,
  };
};

export const parseDateInput = (value) => {
  if (!value) return null;

  const normalizedValue =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
  const date = new Date(normalizedValue);

  return Number.isNaN(date.getTime()) ? null : date;
};

const UZBEK_MONTH_NAMES = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];

const UZBEK_WEEKDAY_NAMES = [
  "yakshanba",
  "dushanba",
  "seshanba",
  "chorshanba",
  "payshanba",
  "juma",
  "shanba",
];

const capitalizeFirstLetter = (value) => value;

export const formatUzbekDay = (value, { includeYear = false, includeWeekday = false } = {}) => {
  const date = parseDateInput(value);
  if (!date) return includeWeekday ? "Noma'lum kun" : "Noma'lum";

  const day = date.getDate();
  const month = UZBEK_MONTH_NAMES[date.getMonth()] ?? "";
  const year = date.getFullYear();
  const weekday = UZBEK_WEEKDAY_NAMES[date.getDay()] ?? "";
  const baseLabel = `${day}-${month}`;
  const fullLabel = includeYear ? `${year}-yil ${baseLabel}` : baseLabel;

  if (!includeWeekday) return fullLabel;
  return `${capitalizeFirstLetter(weekday)}, ${fullLabel}`;
};

export const formatDateTime = (value) => {
  const date = parseDateInput(value);
  if (!date) return "Noma'lum";

  return new Intl.DateTimeFormat("uz-UZ", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const formatShortDateTime = (value) => {
  const date = parseDateInput(value);
  if (!date) return "Noma'lum";

  return new Intl.DateTimeFormat("uz-UZ", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const formatClockTime = (value) => {
  const date = parseDateInput(value);
  if (!date) return "Noma'lum";

  return new Intl.DateTimeFormat("uz-UZ", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export const formatDayLabel = (value) => formatUzbekDay(value);
export const formatDayLabelWithYear = (value) => formatUzbekDay(value, { includeYear: true });
export const formatFullDayLabel = (value) => formatUzbekDay(value, { includeYear: true, includeWeekday: true });

export const resolveMediaUrl = (rawUrl, { useMediaPrefix = true } = {}) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("data:")) {
    return rawUrl;
  }

  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
  if (!apiBase) return rawUrl;

  const normalizedPath = rawUrl.replace(/^\/+/, "");

  if (!useMediaPrefix) {
    return `${apiBase}/${normalizedPath}`;
  }

  const mediaPath = normalizedPath.replace(/^media\/+/, "");
  return `${apiBase}/media/${mediaPath}`;
};

export const getInitials = (value) => {
  const parts = String(value ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  if (parts.length === 0) return "Na";
  return parts.map((part) => part[0]).join("");
};

export const getAuditTone = (action) => {
  const safeAction = String(action ?? "").toLowerCase();

  if (safeAction.includes("submitted")) {
    return {
      dot: "bg-emerald-500",
      line: "from-emerald-400/60 to-teal-400/20",
      chip:
        "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200",
    };
  }

  if (safeAction.includes("created")) {
    return {
      dot: "bg-violet-500",
      line: "from-violet-400/60 to-fuchsia-400/20",
      chip:
        "border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-200",
    };
  }

  return {
    dot: "bg-sky-500",
    line: "from-sky-400/60 to-blue-400/20",
    chip:
      "border-sky-200/80 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200",
  };
};

export const getDisplayName = (user) => {
  const fullName = [user?.first_name, user?.last_name, user?.third_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || user?.username || "Foydalanuvchi";
};

export const buildCertificateLeaderPath = (student) => {
  const params = new URLSearchParams();
  const ownerCandidate =
    student?.user_id ?? student?.user ?? student?.id ?? student?.student_id ?? "";
  const hemisId = student?.hemis_id ?? student?.student_hemis_id ?? "";
  const studentName = student?.student_name ?? student?.full_name ?? "";

  if (ownerCandidate) params.set("owner", String(ownerCandidate));
  if (hemisId) params.set("hemis_id", String(hemisId));
  if (studentName) params.set("name", String(studentName));

  const query = params.toString();
  return query ? `/cer?${query}` : "/cer";
};

export const getSafeArray = (value) => (Array.isArray(value) ? value : []);
export const clampPercent = (value) => Math.min(Math.max(toNumber(value), 0), 100);

export const getRatioPercent = (value, total) => {
  const safeTotal = toNumber(total);

  if (safeTotal <= 0) {
    return 0;
  }

  return clampPercent((toNumber(value) / safeTotal) * 100);
};

export const sumBy = (items, key) =>
  getSafeArray(items).reduce((total, item) => total + toNumber(item?.[key]), 0);

export const getStudentMomentumPercent = (progress) => {
  const courses = getRatioPercent(progress?.courses?.completed, progress?.courses?.total);
  const sections = getRatioPercent(progress?.sections?.completed, progress?.sections?.total);
  const videos = getRatioPercent(progress?.videos?.completed, progress?.videos?.total);
  return Math.round((courses + sections + videos) / 3);
};

export const compareQuizPriority = (left, right) => {
  const leftCanTake = Boolean(left?.can_take);
  const rightCanTake = Boolean(right?.can_take);

  if (leftCanTake !== rightCanTake) {
    return Number(rightCanTake) - Number(leftCanTake);
  }

  const leftDate = parseDateInput(left?.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const rightDate = parseDateInput(right?.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;

  return leftDate - rightDate;
};

export const sortQuizzesByPriority = (items) => getSafeArray(items).slice().sort(compareQuizPriority);
export const getPriorityQuiz = (items) => sortQuizzesByPriority(items)[0] ?? null;
