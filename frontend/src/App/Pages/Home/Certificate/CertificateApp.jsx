import { useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";

import { useCreateCertificate } from "../../../../Hooks/useCreateCertificate";
import { useGetCertificates } from "../../../../Hooks/useGetCertificates";
import { useGetCertificateTypes } from "../../../../Hooks/useGetCertificateType";
import { useGetAllCategories } from "../../../../Hooks/useGetAllCategories";
import { useGetCourses } from "../../../../Hooks/useGetCourses";
import { CertificatesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import CertificateCreateModal from "./components/CertificateCreateModal.jsx";
import CertificateGrid from "./components/CertificateGrid.jsx";
import CertificateOwnerPicker from "./components/CertificateOwnerPicker.jsx";
import CertificateTypePicker from "./components/CertificateTypePicker.jsx";
import {
  createEmptyCertificateForm,
  extractCreateErrorMessage,
  formatDateForApi,
  isPdfFile,
  normalizeSearchText,
} from "./certificateAppUtils.js";
import {
  cleanText,
  getStoredStudentName,
  getStoredUser,
  isExternalCertificate,
} from "./certificateShared.jsx";

const CERTIFICATE_SELECTED_OWNER_STORAGE_KEY = "certificate:selectedOwnerId";
const CERTIFICATE_SELECTED_FILTER_STORAGE_KEY = "certificate:selectedFilter";
const DEFAULT_CERTIFICATE_FILTER_STATE = Object.freeze({
  selectedFilterMode: "all",
  selectedTypeId: "all",
  selectedCategoryId: "all",
  selectedCourseId: "all",
});

const getStoredSelectedOwnerId = () => {
  if (typeof window === "undefined") return "all";

  const storedValue = window.sessionStorage
    .getItem(CERTIFICATE_SELECTED_OWNER_STORAGE_KEY)
    ?.trim();

  return storedValue || "all";
};

const persistSelectedOwnerId = (ownerId) => {
  if (typeof window === "undefined") return;

  const normalizedOwnerId = String(ownerId ?? "").trim();

  if (!normalizedOwnerId || normalizedOwnerId === "all") {
    window.sessionStorage.removeItem(CERTIFICATE_SELECTED_OWNER_STORAGE_KEY);
    return;
  }

  window.sessionStorage.setItem(
    CERTIFICATE_SELECTED_OWNER_STORAGE_KEY,
    normalizedOwnerId,
  );
};

const getStoredCertificateFilterState = () => {
  if (typeof window === "undefined") return DEFAULT_CERTIFICATE_FILTER_STATE;

  try {
    const rawValue = window.sessionStorage.getItem(CERTIFICATE_SELECTED_FILTER_STORAGE_KEY);
    if (!rawValue) return DEFAULT_CERTIFICATE_FILTER_STATE;

    const parsedValue = JSON.parse(rawValue);
    const selectedFilterMode =
      parsedValue?.selectedFilterMode === "type" || parsedValue?.selectedFilterMode === "elearn"
        ? parsedValue.selectedFilterMode
        : "all";
    const selectedTypeId = String(parsedValue?.selectedTypeId ?? "all").trim() || "all";
    const selectedCategoryId = String(parsedValue?.selectedCategoryId ?? "all").trim() || "all";
    const selectedCourseId = String(parsedValue?.selectedCourseId ?? "all").trim() || "all";

    const normalizedState = {
      selectedFilterMode,
      selectedTypeId,
      selectedCategoryId,
      selectedCourseId,
    };

    if (selectedFilterMode === "type") {
      return {
        selectedFilterMode,
        selectedTypeId,
        selectedCategoryId: "all",
        selectedCourseId: "all",
      };
    }

    if (selectedFilterMode === "elearn") {
      return {
        selectedFilterMode,
        selectedTypeId: "all",
        selectedCategoryId,
        selectedCourseId: selectedCategoryId === "all" ? "all" : selectedCourseId,
      };
    }

    return normalizedState;
  } catch {
    return DEFAULT_CERTIFICATE_FILTER_STATE;
  }
};

const persistCertificateFilterState = (filterState) => {
  if (typeof window === "undefined") return;

  const normalizedState = {
    selectedFilterMode:
      filterState?.selectedFilterMode === "type" || filterState?.selectedFilterMode === "elearn"
        ? filterState.selectedFilterMode
        : "all",
    selectedTypeId: String(filterState?.selectedTypeId ?? "all").trim() || "all",
    selectedCategoryId: String(filterState?.selectedCategoryId ?? "all").trim() || "all",
    selectedCourseId: String(filterState?.selectedCourseId ?? "all").trim() || "all",
  };

  if (normalizedState.selectedFilterMode === "type") {
    normalizedState.selectedCategoryId = "all";
    normalizedState.selectedCourseId = "all";
  }

  if (normalizedState.selectedFilterMode === "elearn") {
    normalizedState.selectedTypeId = "all";
    if (normalizedState.selectedCategoryId === "all") {
      normalizedState.selectedCourseId = "all";
    }
  }

  const isDefaultState =
    normalizedState.selectedFilterMode === "all" &&
    normalizedState.selectedTypeId === "all" &&
    normalizedState.selectedCategoryId === "all" &&
    normalizedState.selectedCourseId === "all";

  if (isDefaultState) {
    window.sessionStorage.removeItem(CERTIFICATE_SELECTED_FILTER_STORAGE_KEY);
    return;
  }

  window.sessionStorage.setItem(
    CERTIFICATE_SELECTED_FILTER_STORAGE_KEY,
    JSON.stringify(normalizedState),
  );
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

export default function CertificateApp() {
  const createCertificate = useCreateCertificate();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const storedFilterState = useMemo(() => getStoredCertificateFilterState(), []);

  const fileInputRef = useRef(null);
  const typePickerRef = useRef(null);
  const typeSearchInputRef = useRef(null);
  const ownerPickerRef = useRef(null);
  const ownerSearchInputRef = useRef(null);
  const hasAppliedOwnerQueryRef = useRef(false);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formValues, setFormValues] = useState(() => createEmptyCertificateForm());
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState("");
  const [selectedFilterMode, setSelectedFilterMode] = useState(
    storedFilterState.selectedFilterMode,
  );
  const [selectedTypeId, setSelectedTypeId] = useState(storedFilterState.selectedTypeId);
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(false);
  const [typeSearch, setTypeSearch] = useState("");
  const [isElearnExpanded, setIsElearnExpanded] = useState(
    storedFilterState.selectedFilterMode === "elearn",
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    storedFilterState.selectedCategoryId,
  );
  const [expandedCategoryId, setExpandedCategoryId] = useState(
    storedFilterState.selectedFilterMode === "elearn" &&
      storedFilterState.selectedCategoryId !== "all"
      ? storedFilterState.selectedCategoryId
      : null,
  );
  const [selectedCourseId, setSelectedCourseId] = useState(
    storedFilterState.selectedCourseId,
  );
  const [selectedOwnerId, setSelectedOwnerId] = useState(() => getStoredSelectedOwnerId());
  const [isOwnerPickerOpen, setIsOwnerPickerOpen] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");

  const certificateQueryParams = useMemo(
    () => {
      if (selectedFilterMode === "type" && selectedTypeId !== "all") {
        return {
          certificate_type_id: selectedTypeId,
        };
      }

      if (selectedFilterMode === "elearn") {
        const params = {};

        if (selectedCategoryId !== "all") {
          params.category = selectedCategoryId;
        }

        if (selectedCourseId !== "all") {
          params.category = selectedCategoryId;
          params.course = selectedCourseId;
        }

        return params;
      }

      return {};
    },
    [selectedCategoryId, selectedCourseId, selectedFilterMode, selectedTypeId],
  );

  const { data, isLoading } = useGetCertificates(certificateQueryParams);
  const certificateTypesQuery = useGetCertificateTypes();
  const categoriesQuery = useGetAllCategories();
  const activeCategoryIdForCourses =
    expandedCategoryId || (selectedCategoryId !== "all" ? selectedCategoryId : "");
  const coursesQuery = useGetCourses(activeCategoryIdForCourses);

  const currentUser = useMemo(() => getStoredUser(), []);
  const fallbackStudentName = useMemo(() => getStoredStudentName(), []);
  const currentUserId = useMemo(() => currentUser?.id ?? null, [currentUser]);
  const isAdminView = useMemo(
    () => String(currentUser?.role ?? "").trim().toLowerCase() === "admin",
    [currentUser],
  );

  useEffect(() => {
    document.documentElement.classList.add("certificate-scrollbar");
    document.body.classList.add("certificate-scrollbar");

    return () => {
      document.documentElement.classList.remove("certificate-scrollbar");
      document.body.classList.remove("certificate-scrollbar");
    };
  }, []);

  useEffect(() => {
    if (!isCreateModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isCreateModalOpen]);

  useEffect(() => {
    if (!isCreateModalOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !createCertificate.isPending) {
        setIsCreateModalOpen(false);
        setFormValues(createEmptyCertificateForm());
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [createCertificate.isPending, isCreateModalOpen]);

  useEffect(() => {
    if (!selectedFile) {
      setSelectedFilePreviewUrl("");
      return undefined;
    }

    const nextPreviewUrl = window.URL.createObjectURL(selectedFile);
    setSelectedFilePreviewUrl(nextPreviewUrl);

    return () => {
      window.URL.revokeObjectURL(nextPreviewUrl);
    };
  }, [selectedFile]);

  const accessibleCertificates = useMemo(() => {
    const raw = getArrayData(data);
    if (!Array.isArray(raw)) return [];
    if (currentUserId == null || isAdminView) return raw;
    return raw.filter((cert) => String(cert?.user ?? "") === String(currentUserId));
  }, [currentUserId, data, isAdminView]);

  const certificateTypeOptions = useMemo(() => {
    const raw = getArrayData(certificateTypesQuery.data);

    if (!Array.isArray(raw)) return [];

    return raw
      .map((item) => ({
        value: String(item?.id ?? ""),
        label: cleanText(item?.title, item?.id != null ? `Tur #${item.id}` : "Noma'lum tur"),
        supportText: item?.id != null ? `ID ${item.id}` : "ID ko'rsatilmagan",
        searchText: normalizeSearchText([item?.title, item?.id].filter(Boolean).join(" ")),
      }))
      .filter((item) => item.value)
      .sort((left, right) => left.label.localeCompare(right.label, "uz"));
  }, [certificateTypesQuery.data]);

  const categoryOptions = useMemo(() => {
    const raw = getArrayData(categoriesQuery.data);

    return raw
      .map((item) => ({
        value: String(item?.id ?? ""),
        label: cleanText(item?.title, item?.id != null ? `Kafedra #${item.id}` : "Noma'lum kafedra"),
      }))
      .filter((item) => item.value)
      .sort((left, right) => left.label.localeCompare(right.label, "uz"));
  }, [categoriesQuery.data]);

  const courseOptions = useMemo(() => {
    const raw = getArrayData(coursesQuery.data);

    return raw
      .map((item) => ({
        value: String(item?.id ?? ""),
        label: cleanText(item?.title, item?.id != null ? `Kurs #${item.id}` : "Noma'lum kurs"),
      }))
      .filter((item) => item.value)
      .sort((left, right) => left.label.localeCompare(right.label, "uz"));
  }, [coursesQuery.data]);

  const selectedTypeOption = useMemo(
    () => certificateTypeOptions.find((option) => option.value === selectedTypeId) ?? null,
    [certificateTypeOptions, selectedTypeId],
  );

  const filteredTypeOptions = useMemo(() => {
    const searchQuery = normalizeSearchText(typeSearch);
    if (!searchQuery) return certificateTypeOptions;
    return certificateTypeOptions.filter((option) => option.searchText.includes(searchQuery));
  }, [certificateTypeOptions, typeSearch]);

  const selectedCategoryOption = useMemo(
    () => categoryOptions.find((option) => option.value === selectedCategoryId) ?? null,
    [categoryOptions, selectedCategoryId],
  );

  const selectedCourseOption = useMemo(
    () => courseOptions.find((option) => option.value === selectedCourseId) ?? null,
    [courseOptions, selectedCourseId],
  );

  const selectedTypePickerLabel = useMemo(() => {
    if (selectedFilterMode === "type") {
      return selectedTypeOption?.label || "Sertifikat turi";
    }

    if (selectedFilterMode === "elearn") {
      if (selectedCourseOption && selectedCategoryOption) {
        return `eLearn / ${selectedCategoryOption.label} / ${selectedCourseOption.label}`;
      }

      if (selectedCategoryOption) {
        return `eLearn / ${selectedCategoryOption.label}`;
      }

      return "eLearn";
    }

    return certificateTypesQuery.isLoading ? "Yuklanmoqda..." : "Barcha turlar";
  }, [
    certificateTypesQuery.isLoading,
    selectedCategoryOption,
    selectedCourseOption,
    selectedFilterMode,
    selectedTypeOption,
  ]);

  const ownerOptions = useMemo(() => {
    if (!isAdminView) return [];

    const seenOwnerIds = new Set();

    return accessibleCertificates
      .filter((cert) => {
        const ownerId = String(cert?.user ?? "").trim();
        if (!ownerId || seenOwnerIds.has(ownerId)) return false;
        seenOwnerIds.add(ownerId);
        return true;
      })
      .map((cert) => ({
        value: String(cert?.user),
        label: cleanText(
          cert?.student_name,
          cert?.user != null ? `User #${cert.user}` : "Noma'lum foydalanuvchi",
        ),
        hemisId: cleanText(cert?.student_hemis_id, ""),
        nick: cleanText(
          cert?.student_username ||
            cert?.username ||
            cert?.user_username ||
            cert?.nick ||
            cert?.nickname,
          "",
        ),
        supportText: cleanText(
          [
            cert?.student_username ||
              cert?.username ||
              cert?.user_username ||
              cert?.nick ||
              cert?.nickname,
            cert?.student_group ? `Guruh ${cert.student_group}` : "",
            cert?.student_hemis_id ? `HEMIS ${cert.student_hemis_id}` : "",
          ]
            .filter(Boolean)
            .join(" • "),
          cert?.user != null ? `User #${cert.user}` : "Noma'lum foydalanuvchi",
        ),
        searchText: normalizeSearchText(
          [
            cert?.student_name,
            cert?.student_first_name,
            cert?.student_last_name,
            cert?.student_third_name,
            cert?.student_username,
            cert?.username,
            cert?.user_username,
            cert?.nick,
            cert?.nickname,
            cert?.student_group,
            cert?.student_hemis_id,
          ]
            .filter(Boolean)
            .join(" "),
        ),
      }))
      .sort((left, right) => left.label.localeCompare(right.label, "uz"));
  }, [accessibleCertificates, isAdminView]);

  const selectedOwnerOption = useMemo(
    () => ownerOptions.find((option) => option.value === selectedOwnerId) ?? null,
    [ownerOptions, selectedOwnerId],
  );

  const filteredOwnerOptions = useMemo(() => {
    const searchQuery = normalizeSearchText(ownerSearch);
    if (!searchQuery) return ownerOptions;
    return ownerOptions.filter((option) => option.searchText.includes(searchQuery));
  }, [ownerOptions, ownerSearch]);

  const ownerQuery = useMemo(
    () => ({
      owner: searchParams.get("owner")?.trim() || "",
      hemisId: searchParams.get("hemis_id")?.trim() || "",
      name: searchParams.get("name")?.trim() || "",
    }),
    [searchParams],
  );

  useEffect(() => {
    hasAppliedOwnerQueryRef.current = false;
  }, [ownerQuery.hemisId, ownerQuery.name, ownerQuery.owner]);

  useEffect(() => {
    if (selectedFilterMode !== "type" || selectedTypeId === "all") return;

    const hasSelectedType = certificateTypeOptions.some((option) => option.value === selectedTypeId);
    if (!hasSelectedType) {
      setSelectedFilterMode("all");
      setSelectedTypeId("all");
    }
  }, [certificateTypeOptions, selectedFilterMode, selectedTypeId]);

  useEffect(() => {
    if (selectedCategoryId === "all") return;

    const hasSelectedCategory = categoryOptions.some((option) => option.value === selectedCategoryId);
    if (!hasSelectedCategory) {
      setSelectedCategoryId("all");
      setSelectedCourseId("all");
      setExpandedCategoryId(null);
      if (selectedFilterMode === "elearn") {
        setIsElearnExpanded(true);
      }
    }
  }, [categoryOptions, selectedCategoryId, selectedFilterMode]);

  useEffect(() => {
    if (selectedCourseId === "all") return;

    const hasSelectedCourse = courseOptions.some((option) => option.value === selectedCourseId);
    if (!hasSelectedCourse) {
      setSelectedCourseId("all");
    }
  }, [courseOptions, selectedCourseId]);

  useEffect(() => {
    if (!isAdminView || selectedOwnerId === "all") return;

    const hasSelectedOwner = ownerOptions.some((option) => option.value === selectedOwnerId);
    if (!hasSelectedOwner) {
      setSelectedOwnerId("all");
    }
  }, [isAdminView, ownerOptions, selectedOwnerId]);

  useEffect(() => {
    if (!isAdminView) return;

    persistSelectedOwnerId(selectedOwnerId);
  }, [isAdminView, selectedOwnerId]);

  useEffect(() => {
    persistCertificateFilterState({
      selectedFilterMode,
      selectedTypeId,
      selectedCategoryId,
      selectedCourseId,
    });
  }, [selectedCategoryId, selectedCourseId, selectedFilterMode, selectedTypeId]);

  useEffect(() => {
    if (!isAdminView) return;
    if (hasAppliedOwnerQueryRef.current) return;
    if (!ownerOptions.length) return;
    if (!ownerQuery.owner && !ownerQuery.hemisId && !ownerQuery.name) return;

    const normalizedName = normalizeSearchText(ownerQuery.name);
    const matchedOwner =
      ownerOptions.find((option) => ownerQuery.owner && option.value === ownerQuery.owner) ||
      ownerOptions.find((option) => ownerQuery.hemisId && option.hemisId === ownerQuery.hemisId) ||
      ownerOptions.find((option) => normalizedName && option.searchText.includes(normalizedName));

    if (!matchedOwner) return;

    hasAppliedOwnerQueryRef.current = true;
    setSelectedOwnerId(matchedOwner.value);
    setOwnerSearch("");
    setIsOwnerPickerOpen(false);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("owner");
    nextParams.delete("hemis_id");
    nextParams.delete("name");
    setSearchParams(nextParams, { replace: true });
  }, [
    isAdminView,
    ownerOptions,
    ownerQuery.hemisId,
    ownerQuery.name,
    ownerQuery.owner,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    if (!isTypePickerOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!typePickerRef.current?.contains(event.target)) {
        setIsTypePickerOpen(false);
        setTypeSearch("");
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsTypePickerOpen(false);
        setTypeSearch("");
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isTypePickerOpen]);

  useEffect(() => {
    if (!isTypePickerOpen) return;

    const frameId = window.requestAnimationFrame(() => {
      typeSearchInputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isTypePickerOpen]);

  useEffect(() => {
    if (!isOwnerPickerOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!ownerPickerRef.current?.contains(event.target)) {
        setIsOwnerPickerOpen(false);
        setOwnerSearch("");
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsOwnerPickerOpen(false);
        setOwnerSearch("");
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOwnerPickerOpen]);

  useEffect(() => {
    if (!isOwnerPickerOpen) return;

    const frameId = window.requestAnimationFrame(() => {
      ownerSearchInputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isOwnerPickerOpen]);

  const scopedCertificates = useMemo(() => {
    if (selectedFilterMode !== "elearn") return accessibleCertificates;

    return accessibleCertificates.filter((cert) => {
      if (isExternalCertificate(cert)) return false;
      if (selectedCategoryId !== "all" && String(cert?.category ?? "") !== String(selectedCategoryId)) {
        return false;
      }
      if (selectedCourseId !== "all" && String(cert?.course ?? "") !== String(selectedCourseId)) {
        return false;
      }
      return true;
    });
  }, [accessibleCertificates, selectedCategoryId, selectedCourseId, selectedFilterMode]);

  const certificates = useMemo(() => {
    if (!isAdminView || selectedOwnerId === "all") return scopedCertificates;

    return scopedCertificates.filter(
      (cert) => String(cert?.user ?? "") === String(selectedOwnerId),
    );
  }, [isAdminView, scopedCertificates, selectedOwnerId]);

  const visibleExternalCount = useMemo(
    () => certificates.filter((cert) => isExternalCertificate(cert)).length,
    [certificates],
  );

  const visibleInternalCount = useMemo(
    () => certificates.filter((cert) => !isExternalCertificate(cert)).length,
    [certificates],
  );

  const pageSummaryCards = [
    {
      id: "all",
      title: "Jami sertifikatlar",
      value: certificates.length,
      tone: "bg-sky-500",
    },
    {
      id: "external",
      title: "Qo'shilgan sertifikatlar",
      value: visibleExternalCount,
      tone: "bg-amber-500",
    },
    {
      id: "internal",
      title: "Platforma sertifikatlari",
      value: visibleInternalCount,
      tone: "bg-emerald-500",
    },
  ];


  
  const handleSelectAllTypes = () => {
    setSelectedFilterMode("all");
    setSelectedTypeId("all");
    setSelectedCategoryId("all");
    setSelectedCourseId("all");
    setExpandedCategoryId(null);
    setIsElearnExpanded(false);
    setIsTypePickerOpen(false);
    setTypeSearch("");
  };

  const handleSelectCertificateType = (typeId) => {
    if (typeId === "all") {
      handleSelectAllTypes();
      return;
    }

    setSelectedFilterMode("type");
    setSelectedTypeId(typeId);
    setSelectedCategoryId("all");
    setSelectedCourseId("all");
    setExpandedCategoryId(null);
    setIsElearnExpanded(false);
    setIsTypePickerOpen(false);
    setTypeSearch("");
  };

  const handleSelectElearnRoot = () => {
    setSelectedFilterMode("elearn");
    setSelectedTypeId("all");
    setSelectedCategoryId("all");
    setSelectedCourseId("all");
    setExpandedCategoryId(null);
    setIsElearnExpanded(true);
    setTypeSearch("");
  };

  const handleSelectElearnCategory = (categoryId) => {
    setSelectedFilterMode("elearn");
    setSelectedTypeId("all");
    setSelectedCategoryId(categoryId);
    setSelectedCourseId("all");
    setExpandedCategoryId(categoryId);
    setIsElearnExpanded(true);
    setTypeSearch("");
  };

  const handleSelectElearnCourse = (categoryId, courseId) => {
    setSelectedFilterMode("elearn");
    setSelectedTypeId("all");
    setSelectedCategoryId(categoryId);
    setSelectedCourseId(courseId);
    setExpandedCategoryId(categoryId);
    setIsElearnExpanded(true);
    setTypeSearch("");
  };

  const resetCreateForm = () => {
    setFormValues(createEmptyCertificateForm());
    setSelectedFile(null);
    setSelectedFilePreviewUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const closeCreateModal = () => {
    if (createCertificate.isPending) return;
    setIsCreateModalOpen(false);
    resetCreateForm();
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] ?? null;

    if (!file) {
      setSelectedFile(null);
      setSelectedFilePreviewUrl("");
      return;
    }

    if (!isPdfFile(file)) {
      toast.error("Faqat PDF yuklash mumkin.");
      event.target.value = "";
      setSelectedFile(null);
      setSelectedFilePreviewUrl("");
      return;
    }

    setSelectedFile(file);
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    const selectedCertificateTypeId = String(formValues.certificate_type_id ?? "").trim();

    if (!selectedCertificateTypeId) {
      toast.error("Sertifikat turini tanlang.");
      return;
    }

    if (!selectedFile) {
      toast.error("Tashqi sertifikat uchun PDF fayl majburiy.");
      return;
    }

    if (!isPdfFile(selectedFile)) {
      toast.error("Faqat PDF yuklash mumkin.");
      return;
    }

    const payload = new FormData();
    const trimmedSoha = formValues.soha.trim();
    const trimmedSource = formValues.qayerdan_oldi.trim();
    const formattedDate = formatDateForApi(formValues.qachon_oldi);
    const trimmedReason = formValues.nima_uchun_oldi.trim();

    payload.append("certificate_type", selectedCertificateTypeId);
    if (trimmedSoha) payload.append("soha", trimmedSoha);
    if (trimmedSource) payload.append("qayerdan_oldi", trimmedSource);
    if (formattedDate) payload.append("qachon_oldi", formattedDate);
    if (trimmedReason) payload.append("nima_uchun_oldi", trimmedReason);
    if (selectedFile) payload.append("pdf", selectedFile);

    const toastId = toast.loading("Sertifikat yuborilmoqda...");

    try {
      await createCertificate.mutateAsync(payload);
      toast.success("Sertifikat muvaffaqiyatli qo'shildi.", { id: toastId });
      setIsCreateModalOpen(false);
      resetCreateForm();
    } catch (error) {
      console.error("Certificate create error:", error);
      toast.error(extractCreateErrorMessage(error), { id: toastId });
    }
  };

  if (isLoading) return <CertificatesSkeleton />;

  return (
    <div className="min-h-screen bg-transparent text-slate-900 transition-colors dark:text-slate-100">
      <CertificateCreateModal
        certificateTypeOptions={certificateTypeOptions}
        certificateTypesError={certificateTypesQuery.isError}
        certificateTypesLoading={certificateTypesQuery.isLoading}
        createPending={createCertificate.isPending}
        fileInputRef={fileInputRef}
        formValues={formValues}
        isOpen={isCreateModalOpen}
        onClose={closeCreateModal}
        onFieldChange={(event) => {
          const { name, value } = event.target;
          setFormValues((current) => ({ ...current, [name]: value }));
        }}
        onFileChange={handleFileChange}
        onSubmit={handleCreateSubmit}
        selectedFile={selectedFile}
        selectedFilePreviewUrl={selectedFilePreviewUrl}
      />

      <div className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
        <div className="relative z-20 overflow-visible rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
          <div className="border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:px-6">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="max-w-3xl">
                <div className="flex items-center gap-2">
                  <span className="block h-4 w-1 rounded-full bg-cyan-400" />
                  <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                    Sertifikatlar bo'limi
                  </p>
                </div>

                <h1 className="mt-1 text-[1.95rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                  {isAdminView ? "Sertifikatlar" : "Mening Sertifikatlarim"}
                </h1>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:w-[46rem]">
                {pageSummaryCards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${card.tone}`} />
                        <p className="truncate whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                          {card.title}
                        </p>
                      </div>
                      <p
                        className={`shrink-0 ${
                          card.isTextValue
                            ? "max-w-[8rem] truncate text-sm font-semibold leading-5"
                            : "text-[1.2rem] font-semibold leading-none"
                        } text-slate-900 dark:text-white`}
                      >
                        {card.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="px-5 py-4 dark:bg-slate-950/30 md:px-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-1 flex-wrap items-end gap-3">
                <CertificateTypePicker
                  categoryOptions={categoryOptions}
                  courseOptions={courseOptions}
                  filteredTypeOptions={filteredTypeOptions}
                  isCategoryError={categoriesQuery.isError}
                  isCategoryLoading={categoriesQuery.isLoading}
                  isCourseError={coursesQuery.isError}
                  isCourseLoading={coursesQuery.isLoading}
                  isElearnExpanded={isElearnExpanded}
                  isError={certificateTypesQuery.isError}
                  isLoading={certificateTypesQuery.isLoading}
                  isOpen={isTypePickerOpen}
                  onSelect={handleSelectCertificateType}
                  onSelectAll={handleSelectAllTypes}
                  onSelectCategory={handleSelectElearnCategory}
                  onSelectCourse={handleSelectElearnCourse}
                  onSelectElearn={handleSelectElearnRoot}
                  onToggle={() => {
                    const willOpen = !isTypePickerOpen;
                    setIsTypePickerOpen(willOpen);
                    if (!willOpen) {
                      setTypeSearch("");
                    }
                    if (willOpen) {
                      setIsOwnerPickerOpen(false);
                      setOwnerSearch("");
                    }
                  }}
                  selectedCategoryId={selectedCategoryId}
                  selectedCourseId={selectedCourseId}
                  selectedFilterLabel={selectedTypePickerLabel}
                  selectedFilterMode={selectedFilterMode}
                  selectedTypeId={selectedTypeId}
                  setTypeSearch={setTypeSearch}
                  typeOptions={certificateTypeOptions}
                  typePickerRef={typePickerRef}
                  typeSearch={typeSearch}
                  typeSearchInputRef={typeSearchInputRef}
                />

                {isAdminView ? (
                  <CertificateOwnerPicker
                    filteredOwnerOptions={filteredOwnerOptions}
                    isOpen={isOwnerPickerOpen}
                    onSelect={(ownerId) => {
                      setSelectedOwnerId(ownerId);
                      setIsOwnerPickerOpen(false);
                      setOwnerSearch("");
                    }}
                    onToggle={() => {
                      const willOpen = !isOwnerPickerOpen;
                      setIsOwnerPickerOpen(willOpen);
                      if (!willOpen) {
                        setOwnerSearch("");
                      }
                      if (willOpen) {
                        setIsTypePickerOpen(false);
                        setTypeSearch("");
                      }
                    }}
                    ownerOptions={ownerOptions}
                    ownerPickerRef={ownerPickerRef}
                    ownerSearch={ownerSearch}
                    ownerSearchInputRef={ownerSearchInputRef}
                    selectedOwnerId={selectedOwnerId}
                    selectedOwnerOption={selectedOwnerOption}
                    setOwnerSearch={setOwnerSearch}
                  />
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {isAdminView ? (
                  <button
                    type="button"
                    onClick={() => navigate("/cer/check")}
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    <MagnifyingGlassIcon className="h-5 w-5 text-emerald-500 dark:text-emerald-300" />
                    Tekshirish
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-sky-400 dark:bg-sky-500 dark:hover:bg-sky-400"
                >
                  <PlusIcon className="h-5 w-5" />
                  Qo'shish
                </button>

                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                  </svg>
                  Ortga
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <CertificateGrid
            certificates={certificates}
            fallbackStudentName={fallbackStudentName}
            hasActiveTypeFilter={selectedFilterMode !== "all"}
            isAdminView={isAdminView}
            onOpenCertificate={(certificateId) => navigate(`/cer/view/${certificateId}`)}
            selectedOwnerId={selectedOwnerId}
          />
        </div>
      </div>
    </div>
  );
}
