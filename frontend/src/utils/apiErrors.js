const fallback = status => status === 404 ? "So‘ralgan API manzili topilmadi." : status === 401 ? "Sessiya tugagan. Qayta kiring." : status === 403 ? "Bu amal uchun ruxsat yo‘q." : status >= 500 ? "Serverda xatolik yuz berdi. Qayta urinib ko‘ring." : "So‘rov bajarilmadi.";
export function apiErrorText(error) {
  const status = error?.response?.status || 0;
  const data = error?.response?.data;
  if (typeof data === "string") return /<(?:!doctype|html|head|body)\b/i.test(data) || !data.trim() ? fallback(status) : data.slice(0, 500);
  if (typeof data?.detail === "string") return data.detail.slice(0, 700);
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const message = Object.entries(data).slice(0, 8).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.slice(0, 3).map(item => typeof item === "string" ? item : "Noto‘g‘ri qiymat").join(", ") : typeof value === "string" ? value : "Noto‘g‘ri qiymat"}`).join("; ").slice(0, 1000);
    return message || fallback(status);
  }
  return status ? fallback(status) : error?.message || fallback(0);
}
