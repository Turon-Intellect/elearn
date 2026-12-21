const PDF_NAME_PATTERN = /\.pdf$/i;

export const createEmptyCertificateForm = () => ({
  certificate_type_id: "",
  soha: "",
  qayerdan_oldi: "",
  qachon_oldi: "",
  nima_uchun_oldi: "",
});

export const isPdfFile = (file) =>
  Boolean(file) &&
  (String(file.type || "").includes("pdf") || PDF_NAME_PATTERN.test(String(file.name || "")));

export const formatDateForApi = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split("-");
    return `${day}-${month}-${year}`;
  }

  if (/^\d{2}[./-]\d{2}[./-]\d{4}$/.test(text)) {
    return text.replace(/[./]/g, "-");
  }

  return text;
};

export const extractCreateErrorMessage = (error) => {
  const data = error?.response?.data;

  if (typeof data === "string" && data.trim()) return data;
  if (typeof data?.message === "string" && data.message.trim()) return data.message;

  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      if (Array.isArray(value) && value[0]) return String(value[0]);
      if (typeof value === "string" && value.trim()) return value;
    }
  }

  return error?.message || "Sertifikat yuborishda xatolik yuz berdi.";
};

export const certificateFormInputClassName =
  "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-blue-400 dark:focus:bg-slate-900";

export const normalizeSearchText = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
