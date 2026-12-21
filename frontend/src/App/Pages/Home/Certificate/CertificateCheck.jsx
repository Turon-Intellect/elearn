import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeftIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import CertificatesService from "../../../../services/Certificates.service.js";
import { getStoredAccessToken } from "../../../../services/Users.service.js";
import { useGetCertificateTypes } from "../../../../Hooks/useGetCertificateType.js";
import { CertificatesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import { getStoredUser, isAdmin } from "../../../../utils/auth/currentUser.js";
import {
  cleanText,
  formatDateOnly,
  formatDateTime,
  getCertificateAttachmentKind,
  getCertificateSubtitle,
  getCertificateTitle,
  getStoredStudentName,
  isExternalCertificate,
  resolveAddedAt,
  resolveAttachmentUrl,
  resolveCertificateAttachmentUrl,
  resolveEarnedAt,
  resolveStudentName,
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
import { extractLookupErrorMessage } from "./certificateCheckUtils.js";

const sectionShellClassName =
  "overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]";
const tileClassName =
  "rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/70";
const searchInputClassName =
  "h-12 w-full rounded-xl border border-[#e5e7eb] bg-white py-3 pl-12 pr-4 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500";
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

export default function CertificateCheck() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = getStoredAccessToken();
  const currentUser = getStoredUser();
  const fallbackStudentName = getStoredStudentName();
  const canAccess = isAdmin(currentUser);
  const editFileInputRef = useRef(null);

  const [searchValue, setSearchValue] = useState("");
  const [submittedId, setSubmittedId] = useState("");
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState("");
  const [isPdfPreviewLoading, setIsPdfPreviewLoading] = useState(false);
  const [isDeletePromptOpen, setIsDeletePromptOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormValues, setEditFormValues] = useState(() => createEmptyCertificateForm());
  const [selectedEditFile, setSelectedEditFile] = useState(null);
  const [selectedEditFilePreviewUrl, setSelectedEditFilePreviewUrl] = useState("");

  const certificateTypesQuery = useGetCertificateTypes();

  useEffect(() => {
    document.title = "Sertifikat tekshirish";
  }, []);

  const certificateQuery = useQuery({
    queryKey: ["certificateById", submittedId],
    enabled: Boolean(accessToken && canAccess && submittedId),
    retry: false,
    queryFn: async () => {
      const response = await CertificatesService.getCertificateById(submittedId);
      return response.data?.json ?? response.data;
    },
  });

  const cert = certificateQuery.data ?? null;
  const external = cert ? isExternalCertificate(cert) : false;
  const attachmentUrl = cert ? resolveCertificateAttachmentUrl(cert) : null;
  const downloadUrl = cert ? resolveAttachmentUrl(cert?.download_url) : null;
  const fileActionUrl = downloadUrl || attachmentUrl;
  const qrCodeUrl = cert ? resolveAttachmentUrl(cert?.qr_code_url) : null;
  const attachmentKind = cert ? getCertificateAttachmentKind(cert) : "missing";
  const certificateModeLabel = external ? "Tashqi sertifikat" : "eLearn sertifikati";
  const certificateStatusLabel = fileActionUrl ? "Fayl mavjud" : "Fayl topilmadi";
  const certificateInfoCards = cert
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
        cert?.student_hemis_id
          ? {
              label: "HEMIS ID",
              value: cert.student_hemis_id,
              tone: "violet",
            }
          : null,
        cert?.student_group
          ? {
              label: "Guruh",
              value: cert.student_group,
              tone: "indigo",
            }
          : null,
        {
          label: "Olingan sana",
          value: formatDateOnly(resolveEarnedAt(cert)),
          tone: "emerald",
        },
        {
          label: "Tizimga qo'shilgan",
          value: formatDateTime(resolveAddedAt(cert) || cert?.created_at),
          tone: "violet",
        },
        external
          ? {
              label: "Manba",
              value: cleanText(cert?.qayerdan_oldi, "Ko'rsatilmagan"),
              tone: "amber",
            }
          : {
              label: "Kategoriya",
              value: cleanText(cert?.category_title, "Ko'rsatilmagan"),
              tone: "sky",
            },
        external
          ? {
              label: "Sabab",
              value: cleanText(cert?.nima_uchun_oldi, "Ko'rsatilmagan"),
              tone: "rose",
              fullWidth: true,
            }
          : {
              label: "Kurs",
              value: cleanText(cert?.course_title, "Ko'rsatilmagan"),
              tone: "emerald",
            },
        !external || cleanText(cert?.teacher_names, "")
          ? {
              label: "O'qituvchi",
              value: cleanText(cert?.teacher_names, "Ko'rsatilmagan"),
              tone: "slate",
            }
          : null,
      ].filter(Boolean)
    : [];
  const certificateTypeOptions = getArrayData(certificateTypesQuery.data)
    .map((item) => ({
      value: String(item?.id ?? "").trim(),
      label: cleanText(item?.title, item?.id != null ? `Tur #${item.id}` : "Noma'lum tur"),
    }))
    .filter((item) => item.value)
    .sort((left, right) => left.label.localeCompare(right.label, "uz"));

  if (cert && external) {
    const selectedTypeId = getExternalCertificateTypeId(cert);
    const hasSelectedType =
      selectedTypeId && certificateTypeOptions.some((option) => option.value === selectedTypeId);

    if (selectedTypeId && !hasSelectedType) {
      certificateTypeOptions.unshift({
        value: selectedTypeId,
        label: cleanText(cert?.certificate_type_title, `Tur #${selectedTypeId}`),
      });
    }
  }

  useEffect(() => {
    if (!certificateQuery.isError) return;
    toast.error(extractLookupErrorMessage(certificateQuery.error));
  }, [certificateQuery.error, certificateQuery.isError]);

  useEffect(() => {
    if (!isEditModalOpen && !isDeletePromptOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (isEditing || isDeleting) return;
      setIsEditModalOpen(false);
      setIsDeletePromptOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDeletePromptOpen, isDeleting, isEditModalOpen, isEditing]);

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
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [attachmentKind, attachmentUrl, external]);

  const handleSubmit = (event) => {
    event.preventDefault();

    const trimmedId = searchValue.trim();

    if (!trimmedId) {
      toast.error("Avval sertifikat ID raqamini kiriting.");
      return;
    }

    if (!/^\d+$/.test(trimmedId)) {
      toast.error("ID faqat raqamdan iborat bo'lishi kerak.");
      return;
    }

    if (trimmedId === submittedId) {
      void certificateQuery.refetch();
      return;
    }

    setSubmittedId(trimmedId);
  };

  const resetEditForm = () => {
    setEditFormValues(createEmptyCertificateForm());
    setSelectedEditFile(null);
    setSelectedEditFilePreviewUrl("");
    if (editFileInputRef.current) editFileInputRef.current.value = "";
  };

  const openEditModal = () => {
    if (!cert || !external) return;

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

    if (!cert || !external || isEditing) return;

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
      await Promise.all([
        certificateQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["getCertificates"] }),
      ]);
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

    const toastId = toast.loading("Sertifikat o'chirilmoqda...");

    try {
      setIsDeleting(true);
      await CertificatesService.deleteCertificate(cert.id);
      await queryClient.invalidateQueries({ queryKey: ["getCertificates"] });
      queryClient.removeQueries({ queryKey: ["certificateById", submittedId] });
      setIsDeletePromptOpen(false);
      setSubmittedId("");
      setSearchValue("");
      toast.success("Sertifikat o'chirildi.", { id: toastId });
    } catch (error) {
      console.error("Certificate delete error:", error);
      toast.error(
        error?.response?.data?.detail ||
          error?.message ||
          "Sertifikatni o'chirib bo'lmadi.",
        { id: toastId },
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  if (!currentUser) {
    return <CertificatesSkeleton />;
  }

  if (!canAccess) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <>
      {external ? (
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

      {cert && isDeletePromptOpen ? (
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
                    ID #{cert.id} bo'lgan sertifikat o'chirilsa, uni qayta tiklab bo'lmaydi.
                    O'chirishdan oldin qaroringizni tasdiqlang.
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

      <div className="min-h-screen bg-transparent text-slate-900 dark:text-slate-100">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-10">
        <section className={sectionShellClassName}>
          <div className="border-b border-[#eef2f7] px-5 py-6 dark:border-slate-800 md:px-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-3xl">
                <div className="flex items-center gap-2">
                  <span className="block h-5 w-1 rounded-full bg-emerald-400" />
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                    <ShieldCheckIcon className="h-4 w-4 text-emerald-500 dark:text-emerald-300" />
                    Admin tekshiruv
                  </p>
                </div>

                <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-3xl">
                  Sertifikatni ID bo'yicha tekshirish
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400 md:text-base">
                  ID raqamni kiriting, tizim sertifikatni topib ma'lumotlari va fayl previewini
                  bir joyda ko'rsatadi.
                </p>
              </div>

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

          <form onSubmit={handleSubmit} className="px-5 py-4 md:px-6">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_190px]">
              <label className="relative block">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value.replace(/[^\d]/g, ""))}
                  placeholder="Masalan: 47"
                  className={searchInputClassName}
                />
              </label>

              <button
                type="submit"
                disabled={certificateQuery.isFetching}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MagnifyingGlassIcon className="h-5 w-5" />
                {certificateQuery.isFetching ? "Qidirilmoqda..." : "Tekshirish"}
              </button>
            </div>
          </form>
        </section>

        {!submittedId ? (
          <section className="mt-6 rounded-[1.75rem] border border-dashed border-[#dbe3ee] bg-white px-8 py-14 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_16px_36px_rgba(2,6,23,0.24)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
              <DocumentTextIcon className="h-7 w-7" />
            </div>
            <p className="mt-5 text-xl font-semibold text-slate-900 dark:text-white">
              Hali qidiruv bajarilmadi
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Sertifikat raqamini kiriting, natija shu yerda chiqadi.
            </p>
          </section>
        ) : null}

        {certificateQuery.isError ? (
          <section className="mt-6 rounded-[1.75rem] border border-rose-200 bg-rose-50 px-8 py-12 text-center shadow-sm dark:border-rose-500/20 dark:bg-rose-500/10">
            <p className="text-xl font-semibold text-rose-700 dark:text-rose-300">
              Sertifikat topilmadi
            </p>
            <p className="mt-2 text-sm text-rose-600 dark:text-rose-200/80">
              {extractLookupErrorMessage(certificateQuery.error)}
            </p>
          </section>
        ) : null}

        {cert ? (
          <section className="mt-6 space-y-6">
            <section className={sectionShellClassName}>
              <div className="border-b border-[#eef2f7] px-5 py-6 dark:border-slate-800 md:px-6">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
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

                    <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-3xl">
                      {getCertificateTitle(cert)}
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                      {getCertificateSubtitle(cert)}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#e5e7eb] bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        ID #{cert.id}
                      </span>
                      <span className="rounded-full border border-[#e5e7eb] bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        {cleanText(cert?.serial_number, "Serial yo'q")}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                          fileActionUrl
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
                        }`}
                      >
                        {certificateStatusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {external ? (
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
                      onClick={() => setIsDeletePromptOpen(true)}
                      title="Sertifikatni o'chirish"
                      aria-label="Sertifikatni o'chirish"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 shadow-sm transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:bg-slate-950/80 dark:text-rose-300 dark:hover:bg-rose-500/10"
                    >
                      <TrashIcon className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4 md:p-6">
                {certificateInfoCards.map((item) => (
                  <DetailTile
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    tone={item.tone}
                    fullWidth={item.fullWidth}
                  />
                ))}
              </div>

              {qrCodeUrl ? (
                <div className="border-t border-[#eef2f7] p-5 dark:border-slate-800 md:p-6">
                  <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_180px]">
                    <div>
                      <div className="flex items-center gap-2">
                        <QrCodeIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                          QR Kod
                        </h3>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        QR kodni alohida ochish uchun rasm ustiga bosing.
                      </p>
                    </div>

                    <a
                      href={qrCodeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center overflow-hidden rounded-[1.25rem] border border-[#eef2f7] bg-[#fbfcfe] p-3 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:hover:bg-slate-900"
                    >
                      <img
                        src={qrCodeUrl}
                        alt={`${getCertificateTitle(cert)} QR`}
                        className="h-32 w-32 object-contain"
                      />
                    </a>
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
                <CertificateAttachmentPreview
                  attachmentKind={attachmentKind}
                  attachmentUrl={attachmentUrl}
                  pdfPreviewUrl={pdfPreviewUrl}
                  isPdfPreviewLoading={isPdfPreviewLoading}
                  title={getCertificateTitle(cert)}
                  missingMessage="Ushbu sertifikat uchun preview fayli mavjud emas."
                />
              ) : (
                <CertificateFitPreview cert={cert} fallbackStudentName={fallbackStudentName} heightRatio={0.65} />
              )}
              </div>
            </section>
          </section>
        ) : null}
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


