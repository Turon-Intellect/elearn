import html2canvas from "html2canvas";
import jsPDF from "jspdf";

export const CERT_W = 1754;
export const CERT_H = 1240;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pad2 = (n) => String(n).padStart(2, "0");

const toDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const text = String(value).trim();
  if (!text) return null;

  const direct = new Date(text);
  if (!Number.isNaN(direct.getTime())) return direct;

  const match = text.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})$/);
  if (!match) return null;

  const [, day, month, year] = match;
  const parsed = new Date(`${year}-${month}-${day}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const formatDateOnly = (value) => {
  const date = toDate(value);
  if (!date) return "-";
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
};

export const formatDateTime = (value) => {
  const date = toDate(value);
  if (!date) return "-";
  return `${formatDateOnly(value)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

export const safeFileName = (value = "") => {
  const cleaned = String(value)
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^0-9A-Za-z\u00C0-\u024F\u0400-\u04FF\s_-]/g, "")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();

  return cleaned || "certificate";
};

export const cleanText = (value, fallback = "-") => {
  const cleaned = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
};

export const isExternalCertificate = (cert) =>
  cert?.course == null && cert?.category == null;

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem("data");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getStoredStudentName = () => {
  const user = getStoredUser();
  if (!user) return "FOYDALANUVCHI ISMI";

  const fullName = [user?.first_name, user?.last_name, user?.third_name]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(" ");

  return fullName || cleanText(user?.username, "FOYDALANUVCHI ISMI");
};

export const resolveStudentName = (cert, fallbackStudentName) =>
  cleanText(cert?.student_name, fallbackStudentName || "FOYDALANUVCHI ISMI");

export const resolveEarnedAt = (cert) => {
  if (isExternalCertificate(cert)) {
    return cert?.qachon_oldi || cert?.completed_at || cert?.created_at;
  }

  return cert?.created_at || cert?.completed_at;
};

export const resolveAddedAt = (cert) => {
  if (!isExternalCertificate(cert)) return null;
  return cert?.created_at || null;
};

export const resolveAttachmentUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("data:")) {
    return rawUrl;
  }

  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
  if (!apiBase) return rawUrl;

  const normalizedPath = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
  return `${apiBase}${normalizedPath}`;
};

export const resolveCertificateAttachmentUrl = (cert) => {
  const hasUploadedAsset = Boolean(
    cert?.download_url ||
      cert?.file_url ||
      cert?.pdf_url ||
      cert?.pdf ||
      cert?.file ||
      cert?.has_pdf ||
      cert?.has_file,
  );

  const candidates = [
    cert?.download_url,
    cert?.file_url,
    cert?.pdf_url,
    cert?.pdf,
    cert?.file,
    ...(hasUploadedAsset ? [cert?.public_file_url, cert?.public_certificate_url] : []),
  ];

  for (const candidate of candidates) {
    const resolved = resolveAttachmentUrl(candidate);
    if (resolved) return resolved;
  }

  return null;
};

export const hasCertificateAttachment = (cert) =>
  Boolean(resolveCertificateAttachmentUrl(cert) || cert?.has_pdf || cert?.has_file);

export const getAttachmentKind = (url) => {
  if (!url) return "missing";

  const normalized = url.split("?")[0].toLowerCase();
  if (/\.(png|jpe?g|webp|gif|bmp|svg|avif)$/.test(normalized)) return "image";
  if (/\.pdf$/.test(normalized)) return "pdf";
  return "file";
};

export const getCertificateAttachmentKind = (cert) => {
  const attachmentUrl = resolveCertificateAttachmentUrl(cert);
  if (!attachmentUrl) return "missing";
  if (isExternalCertificate(cert)) return "pdf";

  const resolvedAttachmentKind = getAttachmentKind(attachmentUrl);
  if (resolvedAttachmentKind === "file" && cert?.has_pdf) return "pdf";
  return resolvedAttachmentKind;
};

export const getCertificateTitle = (cert) =>
  cleanText(
    isExternalCertificate(cert) ? cert?.soha || cert?.course_title : cert?.course_title,
    "Sertifikat",
  );

export const getCertificateSubtitle = (cert) =>
  cleanText(
    isExternalCertificate(cert) ? cert?.qayerdan_oldi : cert?.category_title,
    isExternalCertificate(cert) ? "Manba ko'rsatilmagan" : "Kategoriya yo'q",
  );

export const getNameFontSize = (name) => {
  const len = String(name || "").length;
  return clamp(80 - len * 0.78, 46, 70);
};

export const waitForImages = async (rootEl) => {
  if (!rootEl) return;
  const imgs = Array.from(rootEl.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise((resolve) => {
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        });
      }

      if (img.naturalWidth > 0 && typeof img.decode === "function") {
        await img.decode().catch(() => undefined);
      }
    }),
  );
};

const assertRenderableCertificateBox = async (rootEl) => {
  const rect = rootEl.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) return;

  await waitForPaint();

  const retryRect = rootEl.getBoundingClientRect();
  if (retryRect.width > 0 && retryRect.height > 0) return;

  throw new Error("Sertifikat render maydoni hali tayyor emas.");
};

const isZeroSizePatternError = (error) => {
  const message = String(error?.message ?? error ?? "");
  return message.includes("createPattern") && message.includes("width or height of 0");
};

const prepareCertificatePdfClone = (doc, { stripBackgroundImages = false } = {}) => {
  const root = doc.querySelector('[data-pdf-root="1"]');
  if (!root) return;

  root.style.position = "fixed";
  root.style.left = "0";
  root.style.top = "0";
  root.style.width = `${CERT_W}px`;
  root.style.height = `${CERT_H}px`;
  root.style.backgroundColor = "#fdfbf6";
  root.style.color = "#0f172a";
  root.style.transform = "none";
  root.style.boxShadow = "none";

  const cloneWindow = doc.defaultView;
  const elements = [root, ...Array.from(root.querySelectorAll("*"))];

  elements.forEach((element) => {
    const computedStyle = cloneWindow?.getComputedStyle(element);
    const backgroundImage = computedStyle?.backgroundImage || "";
    if (!backgroundImage || backgroundImage === "none") return;

    const rect = element.getBoundingClientRect();
    const isEmptyBox = rect.width <= 0 || rect.height <= 0;
    if (stripBackgroundImages || isEmptyBox) {
      element.style.backgroundImage = "none";
    }
  });
};

const renderCertificateCanvas = (rootEl, { stripBackgroundImages = false } = {}) =>
  html2canvas(rootEl, {
    scale: clamp(window.devicePixelRatio || 1, 2, 3),
    useCORS: true,
    allowTaint: false,
    backgroundColor: "#fdfbf6",
    logging: false,
    imageTimeout: 20000,
    removeContainer: true,
    width: CERT_W,
    height: CERT_H,
    windowWidth: CERT_W,
    windowHeight: CERT_H,
    scrollX: 0,
    scrollY: 0,
    onclone: (doc) => {
      prepareCertificatePdfClone(doc, { stripBackgroundImages });
    },
  });

export const waitForPaint = () =>
  new Promise((resolve) => {
    if (typeof window === "undefined" || !window.requestAnimationFrame) {
      resolve();
      return;
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(resolve);
    });
  });

export const buildCertificatePdfBlob = async (rootEl) => {
  if (!rootEl) throw new Error("Print element topilmadi");

  if (document?.fonts?.ready) await document.fonts.ready;
  await waitForImages(rootEl);
  await waitForPaint();
  await assertRenderableCertificateBox(rootEl);

  let canvas;
  try {
    canvas = await renderCertificateCanvas(rootEl);
  } catch (error) {
    if (!isZeroSizePatternError(error)) throw error;

    await waitForPaint();
    canvas = await renderCertificateCanvas(rootEl, { stripBackgroundImages: true });
  }

  if (!canvas.width || !canvas.height) {
    throw new Error("Canvas bo'sh holatda qaytdi");
  }

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 2;
  const boxW = pageW - margin * 2;
  const boxH = pageH - margin * 2;
  const imgRatio = canvas.width / canvas.height;
  const boxRatio = boxW / boxH;

  let drawW;
  let drawH;
  let x;
  let y;

  if (imgRatio > boxRatio) {
    drawW = boxW;
    drawH = drawW / imgRatio;
    x = margin;
    y = margin + (boxH - drawH) / 2;
  } else {
    drawH = boxH;
    drawW = drawH * imgRatio;
    x = margin + (boxW - drawW) / 2;
    y = margin;
  }

  pdf.addImage(
    canvas.toDataURL("image/png"),
    "PNG",
    x,
    y,
    drawW,
    drawH,
    undefined,
    "SLOW",
  );

  const blob = pdf.output("blob");
  if (!blob) throw new Error("PDF blob yaratilmadi");

  return blob;
};
