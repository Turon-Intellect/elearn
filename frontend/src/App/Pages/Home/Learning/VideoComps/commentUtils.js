export const SOCKET_RECONNECT_DELAYS = [1000, 2000, 5000];
export const SOCKET_PING_INTERVAL = 25000;

export const formatDate = (dateString) =>
  new Date(dateString).toLocaleDateString("uz-UZ", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export const resolveCommentImage = (rawUrl, apiBase) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("data:")) return rawUrl;

  const safeBase = apiBase?.replace(/\/+$/, "");
  if (!safeBase) return rawUrl;

  return `${safeBase}/${rawUrl.replace(/^\/+/, "")}`;
};

export const getCommentUserMeta = (value) => {
  const safeValue = String(value ?? "").trim();
  const match = safeValue.match(/^(.*?)(?:\s*\(([^)]+)\))?$/);

  return {
    name: match?.[1]?.trim() || "Foydalanuvchi",
    role: match?.[2]?.trim() || "",
  };
};

const normalizeComparableText = (value) =>
  String(value ?? "")
    .trim()
    .toLocaleLowerCase("uz-UZ")
    .replace(/\s+/g, " ");

export const formatCommentUserRole = (role) => {
  const rawRole = String(role ?? "").trim();
  const normalizedRole = normalizeComparableText(rawRole);
  const roleLabels = {
    student: "kursant",
    teacher: "o'qituvchi",
    admin: "admin",
  };

  return roleLabels[normalizedRole] ?? rawRole;
};

export const getStoredCommentIdentityCandidates = () => {
  try {
    const user = JSON.parse(localStorage.getItem("data") ?? "null");
    if (!user || typeof user !== "object") return [];

    const fullName = [user?.first_name, user?.last_name, user?.third_name]
      .map((part) => String(part ?? "").trim())
      .filter(Boolean)
      .join(" ");

    const candidates = [
      fullName,
      [user?.first_name, user?.last_name].map((part) => String(part ?? "").trim()).filter(Boolean).join(" "),
      user?.username,
      user?.full_name,
      user?.fullName,
    ]
      .map(normalizeComparableText)
      .filter(Boolean);

    return [...new Set(candidates)];
  } catch {
    return [];
  }
};

export const canDeleteComment = (comment, identityCandidates) => {
  const authorName = normalizeComparableText(getCommentUserMeta(comment?.user).name);
  if (!authorName || identityCandidates.length === 0) return false;

  return identityCandidates.some(
    (candidate) => authorName.startsWith(candidate) || candidate.startsWith(authorName),
  );
};

const getCommentSortValue = (comment) => {
  const parsedDate = Date.parse(comment?.created_at || "");
  if (Number.isFinite(parsedDate)) return parsedDate;

  const parsedId = Number(comment?.id);
  return Number.isFinite(parsedId) ? parsedId : 0;
};

const sortCommentsNewestFirst = (comments) =>
  [...comments].sort((left, right) => getCommentSortValue(right) - getCommentSortValue(left));

export const mergeComments = (currentComments, nextComments) => {
  const map = new Map();

  [...currentComments, ...nextComments].forEach((comment) => {
    if (comment?.id == null) return;
    map.set(String(comment.id), comment);
  });

  return sortCommentsNewestFirst([...map.values()]);
};

export const upsertComment = (comments, comment) => {
  if (!comment?.id) return comments;
  return mergeComments([comment], comments);
};

export const removeCommentById = (comments, commentId) =>
  comments.filter((comment) => String(comment?.id) !== String(commentId));

export const SOCKET_STATUS_META = {
  connecting: {
    label: "Socket ulanmoqda",
    className:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200",
  },
  live: {
    label: "Realtime aktiv",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200",
  },
  reconnecting: {
    label: "Qayta ulanmoqda",
    className:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200",
  },
  rest: {
    label: "REST rejim",
    className:
      "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  },
};
