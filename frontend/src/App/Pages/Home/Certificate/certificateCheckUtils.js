export const inputClassName =
  "w-full rounded-xl border border-slate-200 bg-white py-4 pl-14 pr-4 text-base font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-emerald-400 dark:focus:ring-emerald-500/10";

export const extractLookupErrorMessage = (error) => {
  const data = error?.response?.data;

  if (error?.response?.status === 404) {
    return "Bu ID bo'yicha sertifikat topilmadi.";
  }

  if (typeof data === "string" && data.trim()) return data;
  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  if (typeof data?.message === "string" && data.message.trim()) return data.message;

  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      if (Array.isArray(value) && value[0]) return String(value[0]);
      if (typeof value === "string" && value.trim()) return value;
    }
  }

  return error?.message || "Sertifikatni topishda xatolik yuz berdi.";
};
