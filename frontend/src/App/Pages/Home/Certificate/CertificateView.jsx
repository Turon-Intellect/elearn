import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownTrayIcon,
  ChevronLeftIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  QrCodeIcon,
  SparklesIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { useGetCertificateTypes } from "../../../../Hooks/useGetCertificateType";
import { useGetCertificates } from "../../../../Hooks/useGetCertificates";
import { CertificatesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import CertificatesService from "../../../../services/Certificates.service.js";
import {
  CertificateDesign,
  buildCertificatePdfBlob,
  cleanText,
  formatDateOnly,
  formatDateTime,
  getCertificateAttachmentKind,
  getCertificateTitle,
  getStoredStudentName,
  getStoredUser,
  hasCertificateAttachment,
  isExternalCertificate,
  resolveAddedAt,
  resolveAttachmentUrl,
  resolveCertificateAttachmentUrl,
  resolveEarnedAt,
  resolveStudentName,
  safeFileName,
} from "./certificateShared.jsx";
import {
  createEmptyCertificateForm,
  extractCreateErrorMessage,
  formatDateForApi,
  isPdfFile,
} from "./certificateAppUtils.js";
import CertificateAttachmentPreview from "./components/CertificateAttachmentPreview.jsx";
import CertificateCreateModal from "./components/CertificateCreateModal.jsx";
import CertificateFitPreview from "./components/CertificateFitPreview.jsx";
import CertificateGeneratePrompt from "./components/CertificateGeneratePrompt.jsx";

const sectionShellClassName =
  "overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]";
const tileClassName =
  "rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/70";
const toneClasses = {
  amber: "bg-amber-500",
  cyan: "bg-cyan-400",
  emerald: "bg-emerald-500",
  indigo: "bg-indigo-500",
  rose: "bg-rose-500",
  sky: "bg-sky-500",
  slate: "bg-slate-500",
  violet: "bg-violet-500",
};

const getArrayData = (source) => {
  const raw =
    source?.json ??
    source?.results ??
    source?.data?.json ??
    source?.data?.results ??
    source?.data ??
    source ??
    [];

  return Array.isArray(raw) ? raw : [];
};

const padDatePart = (value) => String(value).padStart(2, "0");

const formatDateForInput = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${day}-${month}-${year}`;
  }

  const dayFirstMatch = text.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})$/);
  if (dayFirstMatch) {
    const [, day, month, year] = dayFirstMatch;
    return `${day}-${month}-${year}`;
  }

  const parsedDate = new Date(text);
  if (Number.isNaN(parsedDate.getTime())) return "";

  return [
    padDatePart(parsedDate.getDate()),
    padDatePart(parsedDate.getMonth() + 1),
    parsedDate.getFullYear(),
  ].join("-");
};

const getExternalCertificateTypeId = (certificate) => {
  const rawValue =
    certificate?.certificate_type_id ??
    certificate?.certificate_type?.id ??
    certificate?.certificate_type ??
    certificate?.type_id ??
    certificate?.type?.id ??
    certificate?.type ??
    "";

  if (rawValue == null || typeof rawValue === "object") return "";
  if (typeof rawValue === "string" && !/^\d+$/.test(rawValue.trim())) return "";
  return String(rawValue).trim();
};

const normalizeTypeLabel = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const resolveExternalCertificateTypeId = (certificate, certificateTypeOptions = []) => {
  const directTypeId = getExternalCertificateTypeId(certificate);
  if (directTypeId) return directTypeId;

  const typeTitle = normalizeTypeLabel(certificate?.certificate_type_title);
  if (!typeTitle) return "";

  return (
    certificateTypeOptions.find((option) => normalizeTypeLabel(option.label) === typeTitle)
      ?.value ?? ""
  );
};

const createCertificateEditForm = (certificate, certificateTypeOptions = []) => ({
  certificate_type_id: resolveExternalCertificateTypeId(certificate, certificateTypeOptions),
  soha: cleanText(certificate?.soha, ""),
  qayerdan_oldi: cleanText(certificate?.qayerdan_oldi, ""),
  qachon_oldi: formatDateForInput(certificate?.qachon_oldi),
  nima_uchun_oldi: cleanText(certificate?.nima_uchun_oldi, ""),
});

export default function CertificateView() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching, refetch } = useGetCertificates();
  const certificateTypesQuery = useGetCertificateTypes();
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeletePromptOpen, setIsDeletePromptOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormValues, setEditFormValues] = useState(() => createEmptyCertificateForm());
  const [selectedEditFile, setSelectedEditFile] = useState(null);
  const [selectedEditFilePreviewUrl, setSelectedEditFilePreviewUrl] = useState("");
  const [isGeneratePromptOpen, setIsGeneratePromptOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState("");
  const [isPdfPreviewLoading, setIsPdfPreviewLoading] = useState(false);
  const editFileInputRef = useRef(null);
  const printRefs = useRef({});
  const didAutoOpenPromptRef = useRef(false);
  const currentUser = useMemo(() => getStoredUser(), []);
  const fallbackStudentName = useMemo(() => getStoredStudentName(), []);
  const currentUserId = useMemo(() => currentUser?.id ?? null, [currentUser]);
  const isAdminView = useMemo(
    () => String(currentUser?.role ?? "").trim().toLowerCase() === "admin",
    [currentUser]
  );

  const certificates = useMemo(() => {
    const raw =
      data?.json ??
      data?.results ??
      data?.data?.json ??
      data?.data?.results ??
      data?.data ??
      data ??
      [];
    if (!Array.isArray(raw)) return [];
    if (currentUserId == null || isAdminView) return raw;
    return raw.filter((cert) => String(cert?.user ?? "") === String(currentUserId));
  }, [currentUserId, data, isAdminView]);

  const routeCertificate = useMemo(() => {
    const certificate = location.state?.certificate;
    if (!certificate?.id) return null;
    return String(certificate.id) === String(id) ? certificate : null;
  }, [id, location.state]);

  const cert = useMemo(
    () => certificates.find((item) => String(item.id) === String(id)) || routeCertificate || null,
    [certificates, id, routeCertificate]
  );

  const external = cert ? isExternalCertificate(cert) : false;
  const downloadUrl = cert ? resolveAttachmentUrl(cert?.download_url) : null;
  const attachmentUrl = cert ? resolveCertificateAttachmentUrl(cert) : null;
  const fileActionUrl = downloadUrl || attachmentUrl;
  const qrCodeUrl = cert ? resolveAttachmentUrl(cert?.qr_code_url) : null;
  const hasStoredAttachment = cert ? hasCertificateAttachment(cert) : false;
  const attachmentKind = cert ? getCertificateAttachmentKind(cert) : "missing";
  const shouldShowGeneratePrompt = Boolean(cert && !external && !hasStoredAttachment);
  const showPreview = external ? Boolean(attachmentUrl) : hasStoredAttachment;
  const certificateModeLabel = external ? "Tashqi sertifikat" : "eLearn sertifikati";
  const certificateStatusLabel = showPreview
    ? "Preview tayyor"
    : shouldShowGeneratePrompt
      ? "PDF yaratilmagan"
      : external
        ? "Fayl kutilmoqda"
        : "PDF kutilmoqda";
  const primaryInfoCards = cert
    ? [
        external
          ? {
              label: "Sertifikat turi",
              value: cleanText(cert?.certificate_type_title, "Ko'rsatilmagan"),
              tone: "amber",
            }
          : null,
        {
          label: "Egasi",
          value: resolveStudentName(cert, fallbackStudentName),
          tone: "sky",
        },
        {
          label: "Olingan sana",
          value: formatDateOnly(resolveEarnedAt(cert)),
          tone: "emerald",
        },
        {
          label: "Tizimga qo'shilgan",
          value: formatDateTime(resolveAddedAt(cert) || cert?.created_at),
          tone: "indigo",
        },
        !external || cleanText(cert?.teacher_names, "")
          ? {
              label: "O'qituvchi",
              value: cleanText(cert?.teacher_names, "Ko'rsatilmagan"),
              tone: "violet",
            }
          : null,
      ].filter(Boolean)
    : [];
  const secondaryInfoCards = cert
    ? external
      ? [
          {
            label: "Manba",
            value: cleanText(cert?.qayerdan_oldi, "Ko'rsatilmagan"),
            tone: "amber",
          },
          {
            label: "Sabab",
            value: cleanText(cert?.nima_uchun_oldi, "Ko'rsatilmagan"),
            tone: "rose",
            fullWidth: true,
          },
        ]
      : [
          {
            label: "Kategoriya",
            value: cleanText(cert?.category_title, "Ko'rsatilmagan"),
            tone: "sky",
          },
          {
            label: "Kurs",
            value: cleanText(cert?.course_title, "Ko'rsatilmagan"),
            tone: "emerald",
          },
        ]
    : [];
  const sidebarInfoCards = cert
    ? [
        {
          label: "Serial",
          value: cleanText(cert?.serial_number, `#${cert.id}`),
          tone: "slate",
        },
        cert?.student_group
          ? {
              label: "Guruh",
              value: cert.student_group,
              tone: "indigo",
            }
          : null,
        cert?.student_hemis_id
          ? {
              label: "HEMIS ID",
              value: cert.student_hemis_id,
              tone: "violet",
            }
          : null,
      ].filter(Boolean)
    : [];
  const certificateTypeOptions = useMemo(() => {
    const options = getArrayData(certificateTypesQuery.data)
      .map((item) => ({
        value: String(item?.id ?? "").trim(),
        label: cleanText(item?.title, item?.id != null ? `Tur #${item.id}` : "Noma'lum tur"),
      }))
      .filter((item) => item.value)
      .sort((left, right) => left.label.localeCompare(right.label, "uz"));

    if (!cert || !external) return options;

    const selectedTypeId = getExternalCertificateTypeId(cert);
    const hasSelectedType =
      selectedTypeId && options.some((option) => option.value === selectedTypeId);

    if (!selectedTypeId || hasSelectedType) return options;

    return [
      {
        value: selectedTypeId,
        label: cleanText(cert?.certificate_type_title, `Tur #${selectedTypeId}`),
      },
      ...options,
    ];
  }, [certificateTypesQuery.data, cert, external]);

  useEffect(() => {
    
    setIsGeneratePromptOpen(false);
    setIsDeletePromptOpen(false);
    setIsEditModalOpen(false);
    setIsEditing(false);
    setSelectedEditFile(null);
    setSelectedEditFilePreviewUrl("");
    didAutoOpenPromptRef.current = false;
  }, [id]);

  useEffect(() => {
    if (!shouldShowGeneratePrompt) return;
    if (didAutoOpenPromptRef.current) return;

    didAutoOpenPromptRef.current = true;
    setIsGeneratePromptOpen(true);
  }, [shouldShowGeneratePrompt]);

  useEffect(() => {
    if (!isEditModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isEditing) {
        setIsEditModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isEditModalOpen, isEditing]);

  useEffect(() => {
    if (!selectedEditFile) {
      setSelectedEditFilePreviewUrl("");
      return undefined;
    }

    const nextPreviewUrl = window.URL.createObjectURL(selectedEditFile);
    setSelectedEditFilePreviewUrl(nextPreviewUrl);

    return () => {
      window.URL.revokeObjectURL(nextPreviewUrl);
    };
  }, [selectedEditFile]);

  useEffect(() => {
    if (!external || attachmentKind !== "pdf" || !attachmentUrl) {
      setPdfPreviewUrl("");
      setIsPdfPreviewLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let objectUrl = "";

    setIsPdfPreviewLoading(true);

    fetch(attachmentUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Preview fetch failed: ${response.status}`);
        }
        return response.blob();
      })
      .then((blob) => {
        objectUrl = window.URL.createObjectURL(blob);
        setPdfPreviewUrl(objectUrl);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("PDF preview error:", error);
          setPdfPreviewUrl("");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsPdfPreviewLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (objectUrl) {
        window.URL.revokeObjectURL(objectUrl);
      }
    };
  }, [attachmentKind, attachmentUrl, external]);

  const openInNewWindow = (rawUrl) => {
    const resolvedUrl = resolveAttachmentUrl(rawUrl);
    if (!resolvedUrl) return false;

    try {
      const popup = window.open(resolvedUrl, "_blank", "noopener,noreferrer");
      if (popup) return true;
    } catch (error) {
      console.error("Window open error:", error);
    }

    const fallbackLink = document.createElement("a");
    fallbackLink.href = resolvedUrl;
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noopener noreferrer";
    document.body.appendChild(fallbackLink);
    fallbackLink.click();
    fallbackLink.remove();
    return true;
  };

  const handleOpenDownloadUrl = () => {
    if (!fileActionUrl) {
      toast.error("Sertifikat fayli hali tayyor emas.");
      return;
    }

    openInNewWindow(fileActionUrl);
  };

  const handleGenerateCertificate = async () => {
    if (!cert || external || isGenerating) return;

    try {
      setIsGenerating(true);

      const element = printRefs.current[String(cert.id)];
      if (!element) {
        throw new Error("Sertifikat render elementi topilmadi.");
      }

      const blob = await buildCertificatePdfBlob(element);
      const fileName = `${safeFileName(getCertificateTitle(cert))}_${cert.id}.pdf`;
      const formData = new FormData();
      formData.append("pdf", blob, fileName);

      await CertificatesService.updateCertificate(cert.id, formData);
      await refetch();
      setIsGeneratePromptOpen(false);
      toast.success("Sertifikat tayyorlandi.");
    } catch (error) {
      console.error("Certificate generate error:", error);
      toast.error(
        error?.response?.data?.detail ||
          error?.message ||
          "Sertifikatni tayyorlab bo'lmadi."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const resetEditForm = () => {
    setEditFormValues(createEmptyCertificateForm());
    setSelectedEditFile(null);
    setSelectedEditFilePreviewUrl("");
    if (editFileInputRef.current) editFileInputRef.current.value = "";
  };

  const openEditModal = () => {
    if (!cert || !external || !isAdminView) return;

    setEditFormValues(createCertificateEditForm(cert, certificateTypeOptions));
    setSelectedEditFile(null);
    setSelectedEditFilePreviewUrl("");
    if (editFileInputRef.current) editFileInputRef.current.value = "";
    setIsEditModalOpen(true);
  };

  const closeEditModal = () => {
    if (isEditing) return;
    setIsEditModalOpen(false);
    resetEditForm();
  };

  const handleEditFieldChange = (event) => {
    const { name, value } = event.target;
    setEditFormValues((current) => ({ ...current, [name]: value }));
  };

  const handleEditFileChange = (event) => {
    const file = event.target.files?.[0] ?? null;

    if (!file) {
      setSelectedEditFile(null);
      setSelectedEditFilePreviewUrl("");
      return;
    }

    if (!isPdfFile(file)) {
      toast.error("Faqat PDF yuklash mumkin.");
      event.target.value = "";
      setSelectedEditFile(null);
      setSelectedEditFilePreviewUrl("");
      return;
    }

    setSelectedEditFile(file);
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();

    if (!cert || !external || !isAdminView || isEditing) return;

    if (selectedEditFile && !isPdfFile(selectedEditFile)) {
      toast.error("Faqat PDF yuklash mumkin.");
      return;
    }

    const selectedCertificateTypeId = String(
      editFormValues.certificate_type_id ?? "",
    ).trim();
    const payload = new FormData();
    const formattedDate = formatDateForApi(editFormValues.qachon_oldi);

    if (selectedCertificateTypeId) {
      payload.append("certificate_type", selectedCertificateTypeId);
    }
    payload.append("soha", editFormValues.soha.trim());
    payload.append("qayerdan_oldi", editFormValues.qayerdan_oldi.trim());
    if (formattedDate) payload.append("qachon_oldi", formattedDate);
    payload.append("nima_uchun_oldi", editFormValues.nima_uchun_oldi.trim());
    if (selectedEditFile) payload.append("pdf", selectedEditFile);

    const toastId = toast.loading("Sertifikat yangilanmoqda...");

    try {
      setIsEditing(true);
      await CertificatesService.updateCertificate(cert.id, payload);
      await queryClient.invalidateQueries({ queryKey: ["getCertificates"] });
      await refetch();
      setIsEditModalOpen(false);
      resetEditForm();
      toast.success("Sertifikat yangilandi.", { id: toastId });
    } catch (error) {
      console.error("Certificate update error:", error);
      toast.error(extractCreateErrorMessage(error), { id: toastId });
    } finally {
      setIsEditing(false);
    }
  };

  const handleDeleteCertificate = async () => {
    if (!cert || isDeleting) return;
    if (!isAdminView) {
      toast.error("Sertifikatni o'chirish faqat admin uchun ruxsat etilgan.");
      return;
    }

    try {
      setIsDeleting(true);
      await CertificatesService.deleteCertificate(cert.id);
      setIsDeletePromptOpen(false);
      toast.success("Sertifikat o'chirildi.");
      navigate("/cer", { replace: true });
    } catch (error) {
      console.error("Certificate delete error:", error);
      toast.error(
        error?.response?.data?.detail ||
          error?.message ||
          "Sertifikatni o'chirib bo'lmadi.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading || (!cert && isFetching)) return <CertificatesSkeleton />;

  if (!cert) {
    return (
      <div className="min-h-screen bg-transparent px-4 py-10 text-slate-900 dark:text-slate-100">
        <div className="mx-auto max-w-3xl rounded-[1.75rem] border border-dashed border-[#dbe3ee] bg-white p-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
            <DocumentTextIcon className="h-7 w-7" />
          </div>
          <p className="mt-5 text-2xl font-semibold text-slate-900 dark:text-white">Sertifikat topilmadi</p>
          <button
            type="button"
            onClick={() => navigate("/cer")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-400"
          >
            <ChevronLeftIcon className="h-5 w-5" />
            Sertifikatlarga qaytish
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!external ? (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: -10000,
            top: -10000,
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          <CertificateDesign
            cert={cert}
            fallbackStudentName={fallbackStudentName}
            ref={(element) => {
              if (element) printRefs.current[String(cert.id)] = element;
              else delete printRefs.current[String(cert.id)];
            }}
          />
        </div>
      ) : null}

      {isAdminView && external ? (
        <CertificateCreateModal
          certificateTypeOptions={certificateTypeOptions}
          certificateTypesError={certificateTypesQuery.isError}
          certificateTypesLoading={certificateTypesQuery.isLoading}
          createPending={isEditing}
          existingFileLabel={`${getCertificateTitle(cert)} PDF`}
          existingFileUrl={attachmentUrl || ""}
          fileInputRef={editFileInputRef}
          formValues={editFormValues}
          isFileRequired={false}
          isOpen={isEditModalOpen}
          mode="edit"
          onClose={closeEditModal}
          onFieldChange={handleEditFieldChange}
          onFileChange={handleEditFileChange}
          onSubmit={handleEditSubmit}
          selectedFile={selectedEditFile}
          selectedFilePreviewUrl={selectedEditFilePreviewUrl}
          submitLabel="Saqlash"
          submittingLabel="Saqlanmoqda..."
        />
      ) : null}

      {shouldShowGeneratePrompt && isGeneratePromptOpen ? (
        <CertificateGeneratePrompt
          isGenerating={isGenerating}
          onClose={() => setIsGeneratePromptOpen(false)}
          onGenerate={() => void handleGenerateCertificate()}
        />
      ) : null}

      {isAdminView && isDeletePromptOpen ? (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Delete modalni yopish"
            onClick={() => {
              if (isDeleting) return;
              setIsDeletePromptOpen(false);
            }}
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
          />

          <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-[1.75rem] border border-rose-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.18)] dark:border-rose-500/20 dark:bg-slate-950/95">
            <div className="border-b border-[#eef2f7] px-6 py-5 dark:border-slate-800">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/12 dark:text-rose-300">
                  <TrashIcon className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-rose-500 dark:text-rose-300">
                    Qayta tiklanmaydigan amal
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                    Sertifikatni o'chirish
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    ID #{cert.id} bo'lgan sertifikat o'chirilsa, uni qayta tiklab
                    bo'lmaydi. O'chirishdan oldin qaroringizni tasdiqlang.
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-5">
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm leading-6 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
                <span className="font-semibold">#{cert.id} id </span>
                sertifikati o'chirilsin. Bu amal qayta tiklanmaydi.
              </div>

              <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setIsDeletePromptOpen(false)}
                    className="inline-flex items-center justify-center rounded-xl border border-[#e5e7eb] px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-[#fafbfd] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    Bekor qilish
                  </button>

                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleDeleteCertificate()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(244,63,94,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-rose-500 hover:shadow-[0_18px_36px_rgba(244,63,94,0.26)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    <TrashIcon className="h-5 w-5" />
                    {isDeleting ? "O'chirilmoqda..." : "Ha, o'chirish"}
                  </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-h-screen bg-transparent text-slate-900 transition-colors dark:text-slate-100">
        <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-10">
          <section className={sectionShellClassName}>
            <div className="border-b border-[#eef2f7] px-5 py-6 dark:border-slate-800 md:px-6">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-3xl">
                  <div className="flex items-center gap-2">
                    <span
                      className={`block h-5 w-1 rounded-full ${
                        external ? "bg-amber-400" : "bg-cyan-400"
                      }`}
                    />
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                      {certificateModeLabel}
                    </p>
                  </div>

                  <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-3xl">
                    {getCertificateTitle(cert)}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400 md:text-base">
                    Batafsil ma'lumotlar pastdagi bloklarda bir martadan jamlangan.
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#e5e7eb] bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                      #{cert.id}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        showPreview
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
                      }`}
                    >
                      {certificateStatusLabel}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {isAdminView ? (
                    <button
                      type="button"
                      onClick={() => setIsDeletePromptOpen(true)}
                      title="Sertifikatni o'chirish"
                      aria-label="Sertifikatni o'chirish"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 shadow-sm transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:bg-slate-950/80 dark:text-rose-300 dark:hover:bg-rose-500/10"
                    >
                      <TrashIcon className="h-5 w-5" />
                    </button>
                  ) : null}

                  {isAdminView && external ? (
                    <button
                      type="button"
                      onClick={openEditModal}
                      title="Tashqi sertifikatni tahrirlash"
                      aria-label="Tashqi sertifikatni tahrirlash"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-600 shadow-sm transition-colors hover:bg-amber-50 dark:border-amber-500/20 dark:bg-slate-950/80 dark:text-amber-300 dark:hover:bg-amber-500/10"
                    >
                      <PencilSquareIcon className="h-5 w-5" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => navigate("/cer")}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    <ChevronLeftIcon className="h-5 w-5" />
                    Ortga
                  </button>
                </div>
              </div>
            </div>
          </section>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <section className={sectionShellClassName}>
                <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:px-6">
                  <div className="flex items-center gap-2">
                    <span className="block h-5 w-1 rounded-full bg-cyan-400" />
                    <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                      Sertifikat ma'lumotlari
                    </h2>
                  </div>
                </div>

                <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4 md:p-6">
                  {primaryInfoCards.map((item) => (
                    <DetailTile
                      key={item.label}
                      label={item.label}
                      value={item.value}
                      tone={item.tone}
                    />
                  ))}
                </div>

                {secondaryInfoCards.length ? (
                  <div className="border-t border-[#eef2f7] p-5 dark:border-slate-800 md:p-6">
                    <div className="grid gap-4 md:grid-cols-2">
                      {secondaryInfoCards.map((item) => (
                        <DetailTile
                          key={item.label}
                          label={item.label}
                          value={item.value}
                          tone={item.tone}
                          fullWidth={item.fullWidth}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              <section className={sectionShellClassName}>
                <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:px-6">
                  <div className="flex items-center gap-2">
                    <span className={`block h-5 w-1 rounded-full ${external ? "bg-amber-400" : "bg-cyan-400"}`} />
                    <div>
                      <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                        {external ? "Fayl preview" : "Sertifikat preview"}
                      </h2>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {external
                          ? "Yuklangan PDF yoki fayl shu yerda ko'rinadi."
                          : "eLearn sertifikati tayyor preview ko'rinishida chiqadi."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 md:p-5">
                  {external ? (
                    showPreview ? (
                      <div className="overflow-hidden rounded-[1.25rem] border border-[#eef2f7] bg-[#fbfcfe] p-3 dark:border-slate-800 dark:bg-slate-900/70">
                        <CertificateAttachmentPreview
                          attachmentKind={attachmentKind}
                          attachmentUrl={attachmentUrl}
                          pdfPreviewUrl={pdfPreviewUrl}
                          isPdfPreviewLoading={isPdfPreviewLoading}
                          title={getCertificateTitle(cert)}
                          missingMessage="Sertifikat fayli hali mavjud emas."
                          missingClassName="flex min-h-[60vh] items-center justify-center rounded-[1rem] bg-white px-6 text-center text-slate-600 dark:bg-slate-950 dark:text-slate-300"
                          unsupportedClassName="flex min-h-[60vh] items-center justify-center rounded-[1rem] bg-white px-6 text-center text-slate-600 dark:bg-slate-950 dark:text-slate-300"
                          imageClassName="mx-auto max-h-[75vh] w-full rounded-[1rem] object-contain"
                        />
                      </div>
                    ) : (
                      <div className="rounded-[1.25rem] border border-dashed border-[#dbe3ee] bg-[#fbfcfe] px-6 py-16 text-center text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                        Sertifikat fayli hali mavjud emas.
                      </div>
                    )
                  ) : showPreview ? (
                    <div className="overflow-hidden rounded-[1.25rem] border border-[#eef2f7] bg-[#fbfcfe] p-3 dark:border-slate-800 dark:bg-slate-900/70 md:p-4">
                      <CertificateFitPreview cert={cert} fallbackStudentName={fallbackStudentName} />
                    </div>
                  ) : (
                    <div className="rounded-[1.25rem] border border-dashed border-[#dbe3ee] bg-[#fbfcfe] px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-lg font-semibold text-slate-900 dark:text-white">
                        Sertifikat tayyor
                      </p>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                        Faqat uni PDF ko'rinishida olish qoldi
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsGeneratePromptOpen(true)}
                        className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-400"
                      >
                        <SparklesIcon className="h-5 w-5" />
                        Sertifikatni olish
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>

            <aside className="space-y-6">
              <section className={sectionShellClassName}>
                <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="block h-5 w-1 rounded-full bg-slate-400" />
                    <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                      Identifikatsiya
                    </h2>
                  </div>
                </div>

                <div className="space-y-3 p-5">
                  {sidebarInfoCards.map((item) => (
                    <DetailTile
                      key={item.label}
                      label={item.label}
                      value={item.value}
                      tone={item.tone}
                    />
                  ))}
                </div>
              </section>

              {qrCodeUrl ? (
                <section className={sectionShellClassName}>
                  <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <QrCodeIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                      <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                        QR Kod
                      </h2>
                    </div>
                  </div>

                  <div className="p-5">
                    <a
                      href={qrCodeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center overflow-hidden rounded-[1.25rem] border border-[#eef2f7] bg-[#fbfcfe] p-4 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:hover:bg-slate-900"
                    >
                      <img
                        src={qrCodeUrl}
                        alt={`${getCertificateTitle(cert)} QR code`}
                        className="mx-auto h-44 w-44 object-contain"
                      />
                    </a>
                  </div>
                </section>
              ) : null}

              <section className={sectionShellClassName}>
                <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <ArrowDownTrayIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                    <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                      Amallar
                    </h2>
                  </div>
                </div>

                <div className="space-y-3 p-5">
                  <button
                    type="button"
                    onClick={handleOpenDownloadUrl}
                    disabled={!fileActionUrl}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <ArrowDownTrayIcon className="h-5 w-5" />
                    {external ? "Faylni yuklab olish" : "PDF yuklab olish"}
                  </button>

                  {!external && !showPreview ? (
                    <button
                      type="button"
                      onClick={() => setIsGeneratePromptOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
                    >
                      <SparklesIcon className="h-5 w-5 text-amber-500 dark:text-amber-300" />
                      Preview tayyorlash
                    </button>
                  ) : null}
                </div>
              </section>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}

function DetailTile({ label, value, tone = "sky", fullWidth = false }) {
  return (
    <div className={`${tileClassName} ${fullWidth ? "md:col-span-2" : ""}`}>
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${toneClasses[tone] || toneClasses.sky}`} />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
      </div>
      <p className="mt-2 text-sm font-semibold leading-6 text-slate-900 dark:text-white">
        {value}
      </p>
    </div>
  );
}


