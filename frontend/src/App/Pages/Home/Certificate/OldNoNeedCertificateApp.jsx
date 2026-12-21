// import { useEffect, useMemo, useRef, useState } from "react";
// import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
// import { toast } from "sonner";
// import { useNavigate, useSearchParams } from "react-router-dom";

// import { useCreateCertificate } from "../../../../Hooks/useCreateCertificate";
// import { useGetCertificates } from "../../../../Hooks/useGetCertificates";
// import { CertificatesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
// import CertificateCreateModal from "./components/CertificateCreateModal.jsx";
// import CertificateGrid from "./components/CertificateGrid.jsx";
// import CertificateOwnerPicker from "./components/CertificateOwnerPicker.jsx";
// import {
//   createEmptyCertificateForm,
//   extractCreateErrorMessage,
//   formatDateForApi,
//   isPdfFile,
//   normalizeSearchText,
// } from "./certificateAppUtils.js";
// import {
//   cleanText,
//   getStoredStudentName,
//   getStoredUser,
// } from "./certificateShared.jsx";

// const CERTIFICATE_SELECTED_OWNER_STORAGE_KEY = "certificate:selectedOwnerId";

// const getStoredSelectedOwnerId = () => {
//   if (typeof window === "undefined") return "all";

//   const storedValue = window.sessionStorage
//     .getItem(CERTIFICATE_SELECTED_OWNER_STORAGE_KEY)
//     ?.trim();

//   return storedValue || "all";
// };

// const persistSelectedOwnerId = (ownerId) => {
//   if (typeof window === "undefined") return;

//   const normalizedOwnerId = String(ownerId ?? "").trim();

//   if (!normalizedOwnerId || normalizedOwnerId === "all") {
//     window.sessionStorage.removeItem(CERTIFICATE_SELECTED_OWNER_STORAGE_KEY);
//     return;
//   }

//   window.sessionStorage.setItem(
//     CERTIFICATE_SELECTED_OWNER_STORAGE_KEY,
//     normalizedOwnerId,
//   );
// };

// export default function CertificateApp() {
//   const { data, isLoading } = useGetCertificates("");
//   const createCertificate = useCreateCertificate();
//   const navigate = useNavigate();
//   const [searchParams, setSearchParams] = useSearchParams();

//   const fileInputRef = useRef(null);
//   const ownerPickerRef = useRef(null);
//   const ownerSearchInputRef = useRef(null);
//   const hasAppliedOwnerQueryRef = useRef(false);

//   const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
//   const [formValues, setFormValues] = useState(() => createEmptyCertificateForm());
//   const [selectedFile, setSelectedFile] = useState(null);
//   const [selectedOwnerId, setSelectedOwnerId] = useState(() => getStoredSelectedOwnerId());
//   const [isOwnerPickerOpen, setIsOwnerPickerOpen] = useState(false);
//   const [ownerSearch, setOwnerSearch] = useState("");

//   const currentUser = useMemo(() => getStoredUser(), []);
//   const fallbackStudentName = useMemo(() => getStoredStudentName(), []);
//   const currentUserId = useMemo(() => currentUser?.id ?? null, [currentUser]);
//   const isAdminView = useMemo(
//     () => String(currentUser?.role ?? "").trim().toLowerCase() === "admin",
//     [currentUser],
//   );

//   useEffect(() => {
//     document.documentElement.classList.add("certificate-scrollbar");
//     document.body.classList.add("certificate-scrollbar");

//     return () => {
//       document.documentElement.classList.remove("certificate-scrollbar");
//       document.body.classList.remove("certificate-scrollbar");
//     };
//   }, []);

//   useEffect(() => {
//     if (!isCreateModalOpen) return undefined;

//     const previousOverflow = document.body.style.overflow;
//     document.body.style.overflow = "hidden";
//     return () => {
//       document.body.style.overflow = previousOverflow;
//     };
//   }, [isCreateModalOpen]);

//   useEffect(() => {
//     if (!isCreateModalOpen) return undefined;

//     const handleKeyDown = (event) => {
//       if (event.key === "Escape" && !createCertificate.isPending) {
//         setIsCreateModalOpen(false);
//         setFormValues(createEmptyCertificateForm());
//         setSelectedFile(null);
//         if (fileInputRef.current) fileInputRef.current.value = "";
//       }
//     };

//     window.addEventListener("keydown", handleKeyDown);
//     return () => {
//       window.removeEventListener("keydown", handleKeyDown);
//     };
//   }, [createCertificate.isPending, isCreateModalOpen]);

//   const accessibleCertificates = useMemo(() => {
//     const raw =
//       data?.json ?? data?.results ?? data?.data?.json ?? data?.data?.results ?? data?.data ?? data ?? [];
//     if (!Array.isArray(raw)) return [];
//     if (currentUserId == null || isAdminView) return raw;
//     return raw.filter((cert) => String(cert?.user ?? "") === String(currentUserId));
//   }, [currentUserId, data, isAdminView]);

//   const ownerOptions = useMemo(() => {
//     if (!isAdminView) return [];

//     const seenOwnerIds = new Set();

//     return accessibleCertificates
//       .filter((cert) => {
//         const ownerId = String(cert?.user ?? "").trim();
//         if (!ownerId || seenOwnerIds.has(ownerId)) return false;
//         seenOwnerIds.add(ownerId);
//         return true;
//       })
//       .map((cert) => ({
//         value: String(cert?.user),
//         label: cleanText(
//           cert?.student_name,
//           cert?.user != null ? `User #${cert.user}` : "Noma'lum foydalanuvchi",
//         ),
//         hemisId: cleanText(cert?.student_hemis_id, ""),
//         nick: cleanText(
//           cert?.student_username ||
//             cert?.username ||
//             cert?.user_username ||
//             cert?.nick ||
//             cert?.nickname,
//           "",
//         ),
//         supportText: cleanText(
//           [
//             cert?.student_username ||
//               cert?.username ||
//               cert?.user_username ||
//               cert?.nick ||
//               cert?.nickname,
//             cert?.student_group ? `Guruh ${cert.student_group}` : "",
//             cert?.student_hemis_id ? `HEMIS ${cert.student_hemis_id}` : "",
//           ]
//             .filter(Boolean)
//             .join(" • "),
//           cert?.user != null ? `User #${cert.user}` : "Noma'lum foydalanuvchi",
//         ),
//         searchText: normalizeSearchText(
//           [
//             cert?.student_name,
//             cert?.student_first_name,
//             cert?.student_last_name,
//             cert?.student_third_name,
//             cert?.student_username,
//             cert?.username,
//             cert?.user_username,
//             cert?.nick,
//             cert?.nickname,
//             cert?.student_group,
//             cert?.student_hemis_id,
//           ]
//             .filter(Boolean)
//             .join(" "),
//         ),
//       }))
//       .sort((left, right) => left.label.localeCompare(right.label, "uz"));
//   }, [accessibleCertificates, isAdminView]);

//   const selectedOwnerOption = useMemo(
//     () => ownerOptions.find((option) => option.value === selectedOwnerId) ?? null,
//     [ownerOptions, selectedOwnerId],
//   );

//   const filteredOwnerOptions = useMemo(() => {
//     const searchQuery = normalizeSearchText(ownerSearch);
//     if (!searchQuery) return ownerOptions;
//     return ownerOptions.filter((option) => option.searchText.includes(searchQuery));
//   }, [ownerOptions, ownerSearch]);

//   const ownerQuery = useMemo(
//     () => ({
//       owner: searchParams.get("owner")?.trim() || "",
//       hemisId: searchParams.get("hemis_id")?.trim() || "",
//       name: searchParams.get("name")?.trim() || "",
//     }),
//     [searchParams],
//   );

//   useEffect(() => {
//     hasAppliedOwnerQueryRef.current = false;
//   }, [ownerQuery.hemisId, ownerQuery.name, ownerQuery.owner]);

//   useEffect(() => {
//     if (!isAdminView || selectedOwnerId === "all") return;

//     const hasSelectedOwner = ownerOptions.some((option) => option.value === selectedOwnerId);
//     if (!hasSelectedOwner) {
//       setSelectedOwnerId("all");
//     }
//   }, [isAdminView, ownerOptions, selectedOwnerId]);

//   useEffect(() => {
//     if (!isAdminView) return;

//     persistSelectedOwnerId(selectedOwnerId);
//   }, [isAdminView, selectedOwnerId]);

//   useEffect(() => {
//     if (!isAdminView) return;
//     if (hasAppliedOwnerQueryRef.current) return;
//     if (!ownerOptions.length) return;
//     if (!ownerQuery.owner && !ownerQuery.hemisId && !ownerQuery.name) return;

//     const normalizedName = normalizeSearchText(ownerQuery.name);
//     const matchedOwner =
//       ownerOptions.find((option) => ownerQuery.owner && option.value === ownerQuery.owner) ||
//       ownerOptions.find((option) => ownerQuery.hemisId && option.hemisId === ownerQuery.hemisId) ||
//       ownerOptions.find((option) => normalizedName && option.searchText.includes(normalizedName));

//     if (!matchedOwner) return;

//     hasAppliedOwnerQueryRef.current = true;
//     setSelectedOwnerId(matchedOwner.value);
//     setOwnerSearch("");
//     setIsOwnerPickerOpen(false);

//     const nextParams = new URLSearchParams(searchParams);
//     nextParams.delete("owner");
//     nextParams.delete("hemis_id");
//     nextParams.delete("name");
//     setSearchParams(nextParams, { replace: true });
//   }, [
//     isAdminView,
//     ownerOptions,
//     ownerQuery.hemisId,
//     ownerQuery.name,
//     ownerQuery.owner,
//     searchParams,
//     setSearchParams,
//   ]);

//   useEffect(() => {
//     if (!isOwnerPickerOpen) return undefined;

//     const handlePointerDown = (event) => {
//       if (!ownerPickerRef.current?.contains(event.target)) {
//         setIsOwnerPickerOpen(false);
//         setOwnerSearch("");
//       }
//     };

//     const handleEscape = (event) => {
//       if (event.key === "Escape") {
//         setIsOwnerPickerOpen(false);
//         setOwnerSearch("");
//       }
//     };

//     document.addEventListener("mousedown", handlePointerDown);
//     window.addEventListener("keydown", handleEscape);

//     return () => {
//       document.removeEventListener("mousedown", handlePointerDown);
//       window.removeEventListener("keydown", handleEscape);
//     };
//   }, [isOwnerPickerOpen]);

//   useEffect(() => {
//     if (!isOwnerPickerOpen) return;

//     const frameId = window.requestAnimationFrame(() => {
//       ownerSearchInputRef.current?.focus();
//     });

//     return () => {
//       window.cancelAnimationFrame(frameId);
//     };
//   }, [isOwnerPickerOpen]);

//   const certificates = useMemo(() => {
//     if (!isAdminView || selectedOwnerId === "all") return accessibleCertificates;

//     return accessibleCertificates.filter(
//       (cert) => String(cert?.user ?? "") === String(selectedOwnerId),
//     );
//   }, [accessibleCertificates, isAdminView, selectedOwnerId]);

//   const resetCreateForm = () => {
//     setFormValues(createEmptyCertificateForm());
//     setSelectedFile(null);
//     if (fileInputRef.current) fileInputRef.current.value = "";
//   };

//   const closeCreateModal = () => {
//     if (createCertificate.isPending) return;
//     setIsCreateModalOpen(false);
//     resetCreateForm();
//   };

//   const handleFileChange = (event) => {
//     const file = event.target.files?.[0] ?? null;

//     if (!file) {
//       setSelectedFile(null);
//       return;
//     }

//     if (!isPdfFile(file)) {
//       toast.error("Faqat PDF yuklash mumkin.");
//       event.target.value = "";
//       setSelectedFile(null);
//       return;
//     }

//     setSelectedFile(file);
//   };

//   const handleCreateSubmit = async (event) => {
//     event.preventDefault();

//     if (selectedFile && !isPdfFile(selectedFile)) {
//       toast.error("Faqat PDF yuklash mumkin.");
//       return;
//     }

//     const payload = new FormData();
//     const trimmedSoha = formValues.soha.trim();
//     const trimmedSource = formValues.qayerdan_oldi.trim();
//     const formattedDate = formatDateForApi(formValues.qachon_oldi);
//     const trimmedReason = formValues.nima_uchun_oldi.trim();

//     if (trimmedSoha) payload.append("soha", trimmedSoha);
//     if (trimmedSource) payload.append("qayerdan_oldi", trimmedSource);
//     if (formattedDate) payload.append("qachon_oldi", formattedDate);
//     if (trimmedReason) payload.append("nima_uchun_oldi", trimmedReason);
//     if (selectedFile) payload.append("pdf", selectedFile);

//     const toastId = toast.loading("Sertifikat yuborilmoqda...");

//     try {
//       await createCertificate.mutateAsync(payload);
//       toast.success("Sertifikat muvaffaqiyatli qo'shildi.", { id: toastId });
//       setIsCreateModalOpen(false);
//       resetCreateForm();
//     } catch (error) {
//       console.error("Certificate create error:", error);
//       toast.error(extractCreateErrorMessage(error), { id: toastId });
//     }
//   };

//   if (isLoading) return <CertificatesSkeleton />;

//   return (
//     <div className="min-h-screen bg-transparent text-slate-900 transition-colors dark:text-slate-100">
//       <CertificateCreateModal
//         createPending={createCertificate.isPending}
//         fileInputRef={fileInputRef}
//         formValues={formValues}
//         isOpen={isCreateModalOpen}
//         onClose={closeCreateModal}
//         onFieldChange={(event) => {
//           const { name, value } = event.target;
//           setFormValues((current) => ({ ...current, [name]: value }));
//         }}
//         onFileChange={handleFileChange}
//         onSubmit={handleCreateSubmit}
//         selectedFile={selectedFile}
//       />

//       <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-10">
//         <div className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-8">
//           <div>
//             <h1 className="text-2xl font-semibold md:text-3xl">
//               {isAdminView ? "Sertifikatlar" : "Mening Sertifikatlarim"}
//             </h1>
//             <p className="mt-1 text-sm text-slate-700 dark:text-slate-400 md:text-base">
//               {isAdminView
//                 ? "Barcha sertifikatlarni ko'ring va egasi bo'yicha saralang."
//                 : "Barcha sertifikatlaringiz to'liq ma'lumot bilan."}
//             </p>
//           </div>

//           <div className="flex flex-wrap items-end justify-end gap-3">
//             {isAdminView ? (
//               <CertificateOwnerPicker
//                 filteredOwnerOptions={filteredOwnerOptions}
//                 isOpen={isOwnerPickerOpen}
//                 onSelect={(ownerId) => {
//                   setSelectedOwnerId(ownerId);
//                   setIsOwnerPickerOpen(false);
//                   setOwnerSearch("");
//                 }}
//                 onToggle={() => {
//                   setIsOwnerPickerOpen((current) => !current);
//                   if (isOwnerPickerOpen) {
//                     setOwnerSearch("");
//                   }
//                 }}
//                 ownerOptions={ownerOptions}
//                 ownerPickerRef={ownerPickerRef}
//                 ownerSearch={ownerSearch}
//                 ownerSearchInputRef={ownerSearchInputRef}
//                 selectedOwnerId={selectedOwnerId}
//                 selectedOwnerOption={selectedOwnerOption}
//                 setOwnerSearch={setOwnerSearch}
//               />
//             ) : null}
//   {isAdminView ? (
//               <CertificateOwnerPicker
//                 filteredOwnerOptions={filteredOwnerOptions}
//                 isOpen={isOwnerPickerOpen}
//                 onSelect={(ownerId) => {
//                   setSelectedOwnerId(ownerId);
//                   setIsOwnerPickerOpen(false);
//                   setOwnerSearch("");
//                 }}
//                 onToggle={() => {
//                   setIsOwnerPickerOpen((current) => !current);
//                   if (isOwnerPickerOpen) {
//                     setOwnerSearch("");
//                   }
//                 }}
//                 ownerOptions={ownerOptions}
//                 ownerPickerRef={ownerPickerRef}
//                 ownerSearch={ownerSearch}
//                 ownerSearchInputRef={ownerSearchInputRef}
//                 selectedOwnerId={selectedOwnerId}
//                 selectedOwnerOption={selectedOwnerOption}
//                 setOwnerSearch={setOwnerSearch}
//               />
//             ) : null}
//             {isAdminView ? (
//               <button
//                 type="button"
//                 onClick={() => navigate("/cer/check")}
//                 title="Sertifikatni ID bo'yicha tekshirish"
//                 aria-label="Sertifikatni ID bo'yicha tekshirish"
//                 className="group/check relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all duration-500 hover:scale-110 hover:shadow-2xl active:scale-95 dark:border-white/10 dark:bg-white/5"
//               >
//                 <div className="absolute inset-0 z-0 translate-y-14 bg-emerald-600 transition-transform duration-500 ease-out group-hover/check:translate-y-0" />
//                 <MagnifyingGlassIcon className="relative z-10 h-6 w-6 text-slate-600 transition-colors duration-500 group-hover/check:text-white dark:text-slate-300" />
//               </button>
//             ) : null}

//             <button
//               type="button"
//               onClick={() => setIsCreateModalOpen(true)}
//               title="Sertifikat qo'shish"
//               aria-label="Sertifikat qo'shish"
//               className="group/add relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all duration-500 hover:scale-110 hover:shadow-2xl active:scale-95 dark:border-white/10 dark:bg-white/5"
//             >
//               <div className="absolute inset-0 z-0 translate-y-14 bg-blue-600 transition-transform duration-500 ease-out group-hover/add:translate-y-0" />
//               <PlusIcon className="relative z-10 h-6 w-6 text-slate-600 transition-colors duration-500 group-hover/add:text-white dark:text-slate-300" />
//             </button>

//             <button
//               type="button"
//               onClick={() => navigate(-1)}
//               title="Ortga"
//               aria-label="Ortga"
//               className="group/back relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all duration-500 hover:scale-110 hover:shadow-2xl active:scale-95 dark:border-white/10 dark:bg-white/5"
//             >
//               <div className="absolute inset-0 z-0 translate-y-14 bg-blue-600 transition-transform duration-500 ease-out group-hover/back:translate-y-0" />
//               <div className="relative z-10 transition-transform duration-300 group-hover/back:-translate-x-1">
//                 <svg
//                   className="h-6 w-6 text-slate-600 transition-colors duration-500 group-hover/back:text-white dark:text-slate-300"
//                   fill="none"
//                   stroke="currentColor"
//                   viewBox="0 0 24 24"
//                   strokeWidth="2.5"
//                 >
//                   <path
//                     strokeLinecap="round"
//                     strokeLinejoin="round"
//                     d="M15.75 19.5L8.25 12l7.5-7.5"
//                   />
//                 </svg>
//               </div>
//             </button>
//           </div>
//         </div>

//         <CertificateGrid
//           certificates={certificates}
//           fallbackStudentName={fallbackStudentName}
//           isAdminView={isAdminView}
//           onOpenCertificate={(certificateId) => navigate(`/cer/view/${certificateId}`)}
//           selectedOwnerId={selectedOwnerId}
//         />
//       </div>
//     </div>
//   );
// }
