// @ts-check

const safeJsonParse = (value) => {
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export const getStoredUser = () => safeJsonParse(localStorage.getItem("data")) ?? null;

export const getUserRole = (user = getStoredUser()) => {
  return String(user?.role ?? "").trim().toLowerCase();
};

export const isStudent = (user = getStoredUser()) => getUserRole(user) === "student";

export const isTeacher = (user = getStoredUser()) => getUserRole(user) === "teacher";

export const isAdmin = (user = getStoredUser()) => getUserRole(user) === "admin";

export const canAccessResultsHistory = (user = getStoredUser()) => {
  const role = getUserRole(user);
  return role === "student" || role === "teacher" || role === "admin";
};

export const getResultsHistoryScope = (user = getStoredUser()) => {
  const role = getUserRole(user);
  return canAccessResultsHistory(user) ? role : null;
};

export const canSeeResultsHistoryNav = (user = getStoredUser()) => {
  return canAccessResultsHistory(user);
};

export const canAccessTeacherResultsHistory = (user = getStoredUser()) => {
  const role = getUserRole(user);
  return role === "teacher" || role === "admin";
};

export const canSeeTeacherResultsHistoryNav = (user = getStoredUser()) => {
  return isTeacher(user);
};

export const getUserDisplayName = (user = getStoredUser()) => {
  const fullName = [user?.first_name, user?.last_name, user?.third_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  return fullName || user?.username || user?.display_name || "Foydalanuvchi";
};
