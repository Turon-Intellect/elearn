import {
  formatDateOnly,
  getCertificateTitle,
  hasCertificateAttachment,
  resolveAttachmentUrl,
  resolveCertificateAttachmentUrl,
  safeFileName,
} from "../Certificate/certificateShared.jsx";

export const CERTIFICATE_SOURCE_LABEL = "Frontend";
export const CERTIFICATE_REASON = "Kursni muvaffaqiyatli tamomlagani uchun";

const unwrapApiPayload = (payload) =>
  payload?.json ?? payload?.data?.json ?? payload?.data ?? payload;

const looksLikeCertificateRecord = (value) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      (value?.id != null ||
        value?.serial_number ||
        value?.course != null ||
        value?.course_id != null ||
        value?.course_title ||
        value?.public_certificate_url ||
        value?.public_file_url),
  );

export const normalizeCourseCertificateStatus = (payload) => {
  const raw = unwrapApiPayload(payload) ?? {};

  if (
    raw &&
    typeof raw === "object" &&
    ("next_action" in raw ||
      "has_certificate" in raw ||
      "can_get_certificate" in raw ||
      "needs_pdf_upload" in raw ||
      "certificate" in raw ||
      "status" in raw ||
      "reason" in raw)
  ) {
    return raw;
  }

  if (raw?.result && typeof raw.result === "object") {
    return raw.result;
  }

  return raw;
};

export const extractCertificateRecord = (payload) => {
  const raw = unwrapApiPayload(payload) ?? {};
  const candidate =
    raw?.certificate ??
    raw?.result?.certificate ??
    raw?.result ??
    raw;

  return looksLikeCertificateRecord(candidate) ? candidate : null;
};

const sortCertificatesByNewest = (left, right) => {
  const leftTime = new Date(left?.created_at ?? left?.completed_at ?? 0).getTime();
  const rightTime = new Date(right?.created_at ?? right?.completed_at ?? 0).getTime();

  if (leftTime !== rightTime) return rightTime - leftTime;

  return Number(right?.id ?? 0) - Number(left?.id ?? 0);
};

export const extractCertificateCollection = (payload) => {
  const raw = unwrapApiPayload(payload) ?? {};

  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.results)) return raw.results;
  if (Array.isArray(raw?.items)) return raw.items;

  return [];
};

export const findCourseCertificateRecord = (payload, courseId) => {
  const normalizedCourseId = String(courseId ?? "").trim();
  if (!normalizedCourseId) return null;

  const courseCertificates = extractCertificateCollection(payload)
    .filter((certificate) => {
      const certificateCourseId = certificate?.course ?? certificate?.course_id;
      return String(certificateCourseId ?? "").trim() === normalizedCourseId;
    })
    .sort(sortCertificatesByNewest);

  return courseCertificates[0] ?? null;
};

export const getCertificateFlowAction = (status) => {
  const certificate = status?.certificate ?? null;
  const openUrl = resolveCertificateAttachmentUrl(certificate);
  const hasStoredAttachment = hasCertificateAttachment(certificate);

  if (certificate?.id && (hasStoredAttachment || openUrl)) return "view_certificate";
  if (status?.status === "already_issued") {
    return certificate?.id ? "render_certificate" : "fetch_existing_certificate";
  }
  if (status?.next_action) return status.next_action;
  if (status?.needs_pdf_upload && certificate) return "render_certificate";
  if (certificate) return "render_certificate";
  if (status?.can_get_certificate) return "create_certificate";
  return "course_not_completed";
};

export const openCertificateUrl = (rawUrl) => {
  const resolvedUrl = resolveAttachmentUrl(rawUrl);
  if (!resolvedUrl) return false;

  const popup = window.open(resolvedUrl, "_blank", "noopener,noreferrer");
  if (!popup) {
    window.location.assign(resolvedUrl);
  }

  return true;
};

export const extractCertificateErrorMessage = (error) => {
  const data = error?.response?.data;

  if (typeof data === "string" && data.trim()) return data;
  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  if (typeof data?.message === "string" && data.message.trim()) return data.message;

  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      if (Array.isArray(value) && value[0]) return String(value[0]);
      if (typeof value === "string" && value.trim()) return value;
    }
  }

  return error?.message || "Sertifikat jarayonida xatolik yuz berdi.";
};

export const buildCreateCertificatePayload = (courseId) => ({
  course_id: Number(courseId),
  qayerdan_oldi: CERTIFICATE_SOURCE_LABEL,
  qachon_oldi: formatDateOnly(new Date()),
  nima_uchun_oldi: CERTIFICATE_REASON,
});

export const buildCertificatePdfFileName = (certificate) =>
  `${safeFileName(getCertificateTitle(certificate))}_${certificate.id}.pdf`;
