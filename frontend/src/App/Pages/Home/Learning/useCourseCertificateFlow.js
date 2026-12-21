import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import CertificatesService from "../../../../services/Certificates.service.js";
import {
  buildCertificatePdfBlob,
  formatDateOnly,
  getCertificateTitle,
  getStoredUser,
  hasCertificateAttachment,
  resolveCertificateAttachmentUrl,
  safeFileName,
  waitForPaint,
} from "../Certificate/certificateShared.jsx";
import {
  CERTIFICATE_REASON,
  CERTIFICATE_SOURCE_LABEL,
  extractCertificateErrorMessage,
  findCourseCertificateRecord,
  extractCertificateRecord,
  getCertificateFlowAction,
  normalizeCourseCertificateStatus,
} from "./videosUtils.js";

const createCertificatePayload = (courseId) => ({
  course_id: Number(courseId),
  qayerdan_oldi: CERTIFICATE_SOURCE_LABEL,
  qachon_oldi: formatDateOnly(new Date()),
  nima_uchun_oldi: CERTIFICATE_REASON,
});

const buildCertificateFileName = (certificate) =>
  `${safeFileName(getCertificateTitle(certificate))}_${certificate.id}.pdf`;

const buildNonAdminCourseStatus = (certificate) => {
  if (!certificate?.id) {
    return {
      status: "course_not_completed",
      has_certificate: false,
      can_get_certificate: false,
      certificate: null,
      reason: "Bu kurs uchun sertifikat topilmadi.",
    };
  }

  return {
    status: "already_issued",
    has_certificate: true,
    can_get_certificate: false,
    needs_pdf_upload: !hasCertificateAttachment(certificate),
    certificate,
    reason: "Siz bu kurs uchun sertifikat olgansiz.",
  };
};

const fetchCourseCertificateStatus = async (idCourse, isAdminView) => {
  if (!idCourse) return null;

  if (isAdminView) {
    const response = await CertificatesService.checkCourse(idCourse);
    return normalizeCourseCertificateStatus(response.data);
  }

  const response = await CertificatesService.getCertificates({
    course: idCourse,
  });
  const existingCertificate = findCourseCertificateRecord(response.data, idCourse);

  return buildNonAdminCourseStatus(existingCertificate);
};

export default function useCourseCertificateFlow(idCourse) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useMemo(() => getStoredUser(), []);
  const isAdminView = useMemo(
    () => String(currentUser?.role ?? "").trim().toLowerCase() === "admin",
    [currentUser],
  );
  const [certificateStatus, setCertificateStatus] = useState(null);
  const [isCertificateChecking, setIsCertificateChecking] = useState(false);
  const [isCertificateProcessing, setIsCertificateProcessing] = useState(false);
  const [isCertificatePromptOpen, setIsCertificatePromptOpen] = useState(false);

  const certificateRenderRef = useRef(null);
  const didShowCertificatePromptRef = useRef(false);

  useEffect(() => {
    setCertificateStatus(null);
    setIsCertificatePromptOpen(false);
    didShowCertificatePromptRef.current = false;
  }, [idCourse, isAdminView]);

  useEffect(() => {
    if (!idCourse) return undefined;

    let isMounted = true;

    const loadCourseCertificateStatus = async () => {
      try {
        setIsCertificateChecking(true);
        const nextStatus = await fetchCourseCertificateStatus(idCourse, isAdminView);

        if (!isMounted) return;
        setCertificateStatus(nextStatus);
      } catch (error) {
        if (isMounted) {
          console.error("certificate status error:", error);
        }
      } finally {
        if (isMounted) {
          setIsCertificateChecking(false);
        }
      }
    };

    void loadCourseCertificateStatus();

    return () => {
      isMounted = false;
    };
  }, [idCourse, isAdminView]);

  const refreshCourseCertificateStatus = async () => {
    if (!idCourse) return null;

    setIsCertificateChecking(true);

    try {
      const nextStatus = await fetchCourseCertificateStatus(idCourse, isAdminView);
      setCertificateStatus(nextStatus);
      return nextStatus;
    } catch (error) {
      console.error("certificate status error:", error);
      throw error;
    } finally {
      setIsCertificateChecking(false);
    }
  };

  const openCertificateView = (certificate) => {
    if (!certificate?.id) {
      throw new Error("Sertifikat ID topilmadi.");
    }

    navigate(`/cer/view/${certificate.id}`, {
      state: {
        certificate,
      },
    });
  };

  const getExistingCourseCertificate = async () => {
    if (!idCourse) return null;

    const scopedResponse = await CertificatesService.getCertificates({
      course: idCourse,
    });

    return findCourseCertificateRecord(scopedResponse.data, idCourse);
  };

  const ensureCertificateRenderTarget = async (certificate) => {
    setCertificateStatus((current) => ({
      ...(current ?? {}),
      certificate,
    }));

    await new Promise((resolve) => window.setTimeout(resolve, 0));
    await waitForPaint();

    const element = certificateRenderRef.current;
    if (!element) {
      throw new Error("Sertifikat render elementi topilmadi.");
    }

    return element;
  };

  const uploadRenderedCertificate = async (certificate) => {
    if (!certificate?.id) {
      throw new Error("Sertifikat ID topilmadi.");
    }

    const renderElement = await ensureCertificateRenderTarget(certificate);
    const pdfBlob = await buildCertificatePdfBlob(renderElement);
    const fileName = buildCertificateFileName(certificate);
    const formData = new FormData();

    formData.append("pdf", pdfBlob, fileName);

    const response = await CertificatesService.updateCertificate(certificate.id, formData);
    return extractCertificateRecord(response.data);
  };

  const handleCertificateAction = async () => {
    if (!idCourse || isCertificateProcessing) return;

    try {
      setIsCertificateProcessing(true);

      let currentStatus = certificateStatus ?? (await refreshCourseCertificateStatus());
      let nextAction = getCertificateFlowAction(currentStatus);

      if (nextAction === "view_certificate" && currentStatus?.certificate?.id) {
        openCertificateView(currentStatus.certificate);
        return;
      }

      if (nextAction === "fetch_existing_certificate") {
        const existingCertificate = await getExistingCourseCertificate();

        if (!existingCertificate?.id) {
          throw new Error("Mavjud sertifikat topilmadi.");
        }

        currentStatus = {
          ...(currentStatus ?? {}),
          certificate: existingCertificate,
        };

        setCertificateStatus(currentStatus);
        nextAction = getCertificateFlowAction(currentStatus);

        if (nextAction === "view_certificate") {
          openCertificateView(existingCertificate);
          return;
        }
      }

      if (nextAction === "course_not_completed" && !currentStatus?.can_get_certificate) {
        toast.error(currentStatus?.reason || "Kurs hali to'liq yakunlanmagan.");
        return;
      }

      if (nextAction === "create_certificate") {
        const createResponse = await CertificatesService.createCertificate(
          createCertificatePayload(idCourse),
        );
        const createdStatus = normalizeCourseCertificateStatus(createResponse.data);
        let createdCertificate =
          createdStatus?.certificate ?? extractCertificateRecord(createResponse.data);

        if (!createdCertificate?.id) {
          createdCertificate = await getExistingCourseCertificate();
        }

        currentStatus = {
          ...(currentStatus ?? {}),
          ...(createdStatus ?? {}),
          certificate: createdCertificate,
        };

        setCertificateStatus(currentStatus);
        void queryClient.invalidateQueries({
          queryKey: ["getCertificates"],
        });
        nextAction = getCertificateFlowAction(currentStatus);
      }

      if (nextAction === "view_certificate" && currentStatus?.certificate?.id) {
        openCertificateView(currentStatus.certificate);
        return;
      }

      if (nextAction !== "render_certificate" && nextAction !== "open_certificate") {
        toast.error(currentStatus?.reason || "Sertifikat hozircha tayyor emas.");
        return;
      }

      const certificateToUpload = currentStatus?.certificate;
      if (!certificateToUpload?.id) {
        throw new Error("Sertifikat metadata topilmadi.");
      }

      if (hasCertificateAttachment(certificateToUpload)) {
        openCertificateView(certificateToUpload);
        return;
      }

      const updatedCertificate = await uploadRenderedCertificate(certificateToUpload);
      const refreshedStatus = await refreshCourseCertificateStatus().catch(() => null);
      const finalCertificate = refreshedStatus?.certificate ?? updatedCertificate;

      setCertificateStatus((current) => ({
        ...(current ?? {}),
        ...(refreshedStatus ?? {}),
        certificate: finalCertificate,
      }));
      void queryClient.invalidateQueries({
        queryKey: ["getCertificates"],
      });

      if (finalCertificate?.id) {
        toast.success("Sertifikat tayyorlandi.");
        openCertificateView(finalCertificate);
        return;
      }

      toast.success("Sertifikat yuklandi, lekin ochish URL hali qaytmadi.");
    } catch (error) {
      console.error("Certificate action error:", error);
      toast.error(extractCertificateErrorMessage(error));
    } finally {
      setIsCertificateProcessing(false);
    }
  };

  const certificateAction = useMemo(() => {
    if (!idCourse) return null;

    if (isCertificateChecking && !certificateStatus) {
      return {
        label: "Sertifikat tekshirilmoqda...",
        helper: "Kurs bo'yicha sertifikat holati olinmoqda.",
        disabled: true,
        tone: "slate",
        onClick: undefined,
      };
    }

    if (isCertificateProcessing) {
      return {
        label: "Sertifikat tayyorlanmoqda...",
        helper: "Frontend dizaynni chizib, PDF faylni backendga saqlayapti.",
        disabled: true,
        tone: "amber",
        onClick: undefined,
      };
    }

    const nextAction = getCertificateFlowAction(certificateStatus);
    const certificate = certificateStatus?.certificate ?? null;
    const isAlreadyIssued = certificateStatus?.status === "already_issued";

    if (
      nextAction === "view_certificate" ||
      nextAction === "fetch_existing_certificate" ||
      (isAlreadyIssued && certificate?.id)
    ) {
      return {
        label: "Sertifikatni ko'rish",
        helper:
          certificateStatus?.reason ||
          certificate?.serial_number ||
          "Oldin berilgan sertifikat ma'lumotini ochadi.",
        disabled: false,
        tone: "emerald",
        onClick: handleCertificateAction,
      };
    }

    if (
      nextAction === "create_certificate" ||
      nextAction === "render_certificate" ||
      certificateStatus?.can_get_certificate
    ) {
      return {
        label: "Sertifikat olish",
        helper: "Tayyor fayl bo'lmasa sertifikat chizilib, avtomatik yuklanadi.",
        disabled: false,
        tone: "amber",
        onClick: handleCertificateAction,
      };
    }

    return {
      label: "Kurs tugatilmagan",
      helper:
        certificateStatus?.reason ||
        "Barcha progress va quiz talablari bajarilgach sertifikat ochiladi.",
      disabled: true,
      tone: "slate",
      onClick: undefined,
    };
  }, [
    certificateStatus,
    handleCertificateAction,
    idCourse,
    isCertificateChecking,
    isCertificateProcessing,
  ]);

  const renderableCertificate = certificateStatus?.certificate ?? null;

  const shouldPromptCertificate = useMemo(() => {
    if (!certificateStatus) return false;

    const nextAction = getCertificateFlowAction(certificateStatus);
    const openUrl = resolveCertificateAttachmentUrl(certificateStatus?.certificate);

    if (openUrl) return false;

    return (
      certificateStatus?.can_get_certificate ||
      certificateStatus?.needs_pdf_upload ||
      nextAction === "create_certificate" ||
      nextAction === "render_certificate"
    );
  }, [certificateStatus]);

  useEffect(() => {
    if (isCertificateChecking || !shouldPromptCertificate) return;
    if (didShowCertificatePromptRef.current) return;

    didShowCertificatePromptRef.current = true;
    setIsCertificatePromptOpen(true);
  }, [isCertificateChecking, shouldPromptCertificate]);

  return {
    certificateAction,
    certificateRenderRef,
    handleCertificateAction,
    isCertificateProcessing,
    isCertificatePromptOpen,
    renderableCertificate,
    setIsCertificatePromptOpen,
  };
}
