export const materialKinds = [
  ["presentation", "Mavzu prezentatsiyasi"], ["lecture", "Ma’ruza matni"],
  ["literature", "Foydali adabiyotlar"], ["software", "Dasturlar"],
];
const mib = 1024 * 1024;
const defaults = {
  presentation: { extensions: [".pdf", ".ppt", ".pptx", ".odp"], max_bytes: 100 * mib },
  lecture: { extensions: [".pdf", ".txt", ".doc", ".docx", ".odt"], max_bytes: 100 * mib },
  literature: { extensions: [".pdf", ".txt", ".doc", ".docx", ".epub", ".djvu"], max_bytes: 100 * mib },
  software: { extensions: [".exe", ".msi", ".zip", ".7z", ".rar"], max_bytes: 2048 * mib },
};
export const materialConfig = (kind, policy) => policy?.[kind] || defaults[kind] || defaults.literature;
export const formatFileSize = bytes => !Number.isFinite(bytes) || bytes < 0 ? "" : bytes >= 1024 * mib ? `${Number((bytes / (1024 * mib)).toFixed(2))} GB` : `${Number((bytes / mib).toFixed(2))} MB`;
export function safeMaterialLink(value) {
  try {
    const link = new URL(String(value).trim());
    return ["http:", "https:"].includes(link.protocol) && !link.username && !link.password ? link.href : null;
  } catch { return null; }
}
export function validateMaterialInput({ kind, file, external_url: url = "", lecture_text: text = "", existingFile = false }, policy) {
  const config = materialConfig(kind, policy);
  if (!file?.size && !url.trim() && !existingFile && !(kind === "lecture" && text.trim())) throw new Error("Fayl yoki havola kiriting; ma’ruza uchun matn kiritish ham mumkin.");
  if (url.trim() && !safeMaterialLink(url)) throw new Error("To‘liq http:// yoki https:// havolani kiriting. Havolada login va parol bo‘lmasin.");
  if (file?.size) {
    if (file.size > config.max_bytes) throw new Error(`Fayl hajmi ${formatFileSize(config.max_bytes)} dan oshmasin.`);
    const extension = `.${file.name.split(".").pop().toLowerCase()}`;
    if (!config.extensions.includes(extension)) throw new Error(`Ruxsat etilgan formatlar: ${config.extensions.join(", ")}.`);
  }
}
