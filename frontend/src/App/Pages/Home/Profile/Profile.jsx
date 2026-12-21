import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AcademicCapIcon,
  ArrowRightOnRectangleIcon,
  BookOpenIcon,
  ClipboardDocumentIcon,
  EyeIcon,
  EyeSlashIcon,
  IdentificationIcon,
  LockClosedIcon,
  PlusIcon,
  TrashIcon,
  UserGroupIcon,
  UserIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { useGetAllCourses } from "../../../../Hooks/useGetAllCourses";
import {
  currentUserQueryKey,
  useGetCurrentUser,
} from "../../../../Hooks/useGetCurrentUser.js";
import { ProfileSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import StudentVerifyModal from "../../../Companents/Students/StudentVerifyModal.jsx";
import UsersService, {
  getStoredAccessToken,
} from "../../../../services/Users.service.js";
import { clearStoredSession } from "../../../../services/tokenStorage.js";
import FaceEnrollmentCard from "../../../Companents/FaceId/FaceEnrollmentCard.jsx";
import ProfileCoursesModal from "./components/ProfileCoursesModal.jsx";
import ProfileInbox from "./components/ProfileInbox.jsx";
import {
  createEmptyPlatformCredential,
  getGroupPrefix,
  getSafeText,
  resolveImageUrl,
} from "./profileUtils.js";

function mapPlatformCredentials(user) {
  return Array.isArray(user?.platform_credentials)
    ? user.platform_credentials.map((item) => ({
        id: item?.id,
        platform_name: item?.platform_name || "",
        platform_link: item?.platform_link || "",
        username: item?.username || "",
        password: item?.password || "",
      }))
    : [];
}

function SurfaceCard({ children, className = "" }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white shadow-[0_12px_36px_-24px_rgba(15,23,42,0.18)] dark:border-white/10 dark:bg-white/[0.04] dark:shadow-none ${className}`}
    >
      {children}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <SurfaceCard className="h-full p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-3 text-3xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-50">
            {value}
          </p>
          {hint ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{hint}</p>
          ) : null}
        </div>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </SurfaceCard>
  );
}

function Badge({ children, tone = "slate" }) {
  const tones = {
    blue: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300",
    emerald:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300",
    slate:
      "border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${tones[tone] || tones.slate}`}
    >
      {children}
    </span>
  );
}

function InfoTile({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-white/5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 break-words text-sm font-medium leading-6 text-slate-900 dark:text-slate-100">
        {value || "—"}
      </p>
    </div>
  );
}

function TabButton({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
        active
          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

function FormField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  rightSlot = null,
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-white/20 dark:focus:ring-white/5"
        />
        {rightSlot ? (
          <div className="absolute inset-y-0 right-2 flex items-center">{rightSlot}</div>
        ) : null}
      </div>
    </label>
  );
}

function ActionButton({
  children,
  onClick,
  variant = "primary",
  className = "",
  disabled = false,
  type = "button",
}) {
  const variants = {
    primary:
      "bg-slate-950 text-white hover:bg-slate-900 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10",
    danger:
      "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-500/20 dark:bg-white/5 dark:text-rose-300 dark:hover:bg-rose-500/10",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function Profile() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = getStoredAccessToken();

  const [user, setUser] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
  const [isCoursesModalOpen, setIsCoursesModalOpen] = useState(false);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [revealedHemisId, setRevealedHemisId] = useState("");
  const [platformCredentials, setPlatformCredentials] = useState([]);
  const [hasPlatformChanges, setHasPlatformChanges] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [activeTab, setActiveTab] = useState("about");

  const currentUserQuery = useGetCurrentUser(accessToken, Boolean(accessToken));
  const {
    data: allCourses,
    isLoading: isCoursesLoading,
    isError: isCoursesError,
    error: coursesError,
  } = useGetAllCourses(isCoursesModalOpen);

  useEffect(() => {
    if (currentUserQuery.data) {
      setUser(currentUserQuery.data);
      setPlatformCredentials(mapPlatformCredentials(currentUserQuery.data));
      setHasPlatformChanges(false);
      return;
    }

    const storedData = localStorage.getItem("data");
    if (!storedData) return;

    try {
      const parsedUser = JSON.parse(storedData);
      setUser(parsedUser);
      setPlatformCredentials(mapPlatformCredentials(parsedUser));
      setHasPlatformChanges(false);
    } catch (error) {
      console.error("Invalid user data in localStorage:", error);
    }
  }, [currentUserQuery.data]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow =
      isCoursesModalOpen || isImagePreviewOpen || isVerifyModalOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isCoursesModalOpen, isImagePreviewOpen, isVerifyModalOpen]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsCoursesModalOpen(false);
        setIsImagePreviewOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const savePlatformsMutation = useMutation({
    mutationFn: async (nextPlatformCredentials) => {
      const payload = {
        platform_credentials: nextPlatformCredentials.map((item) => {
          const normalizedItem = {
            platform_name: item.platform_name.trim(),
            platform_link: item.platform_link.trim(),
            username: item.username.trim(),
            password: item.password.trim(),
          };

          if (item.id) {
            normalizedItem.id = item.id;
          }

          return normalizedItem;
        }),
      };

      const response = await UsersService.updateMe(payload, accessToken);
      return response.data;
    },
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      setPlatformCredentials(mapPlatformCredentials(updatedUser));
      setHasPlatformChanges(false);
      localStorage.setItem("data", JSON.stringify(updatedUser));
      queryClient.setQueryData(currentUserQueryKey, updatedUser);
      toast.success("Platforma ma'lumotlari saqlandi.");
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || "Saqlashda xatolik yuz berdi.");
    },
  });

  const courses = useMemo(() => (Array.isArray(allCourses) ? allCourses : []), [allCourses]);

  if (!user || currentUserQuery.isLoading) {
    return <ProfileSkeleton />;
  }

  const avgMarkNumber = Number.parseFloat(user.avg_mark);
  const avgMark = Number.isFinite(avgMarkNumber) ? avgMarkNumber.toFixed(2) : "0.00";

  const firstName = getSafeText(user.first_name);
  const lastName = getSafeText(user.last_name);
  const thirdName = getSafeText(user.third_name);
  const role = getSafeText(user.role);
  const kurs = getSafeText(user.kurs);
  const groupPrefix = getGroupPrefix(user.group);
  const userPhotoUrl = resolveImageUrl(user.image || user.imgage);

  const nameParts = [user.first_name, user.last_name, user.third_name].filter(Boolean);
  const displayName =
    nameParts.length > 0 ? nameParts.join(" ") : user.username || "Foydalanuvchi";

  const initials =
    `${user.first_name?.[0] || ""}${user.last_name?.[0] || ""}` ||
    user.username?.[0] ||
    "U";

  const completedCoursesCount = courses.filter((course) => course.has_certificate).length;

  const handleLogout = () => {
    clearStoredSession();
    queryClient.clear();
    navigate("/login");
  };

  const handleCopyHemisId = async () => {
    if (!revealedHemisId) {
      toast.error("HEMIS ID hali yashirin.");
      return;
    }

    try {
      await navigator.clipboard.writeText(String(revealedHemisId));
      toast.success("HEMIS ID nusxalandi.");
    } catch {
      toast.error("Nusxalab bo'lmadi.");
    }
  };

  const handlePlatformFieldChange = (index, field, value) => {
    setPlatformCredentials((currentItems) =>
      currentItems.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
    setHasPlatformChanges(true);
  };

  const handleAddPlatform = () => {
    setPlatformCredentials((currentItems) => [
      ...currentItems,
      createEmptyPlatformCredential(),
    ]);
    setHasPlatformChanges(true);
  };

  const handleRemovePlatform = (index) => {
    setPlatformCredentials((currentItems) =>
      currentItems.filter((_, itemIndex) => itemIndex !== index)
    );

    setVisiblePasswords((currentVisibility) => {
      const nextVisibility = {};

      Object.entries(currentVisibility).forEach(([key, isVisible]) => {
        const numericKey = Number(key);
        if (numericKey < index) nextVisibility[numericKey] = isVisible;
        if (numericKey > index) nextVisibility[numericKey - 1] = isVisible;
      });

      return nextVisibility;
    });

    setHasPlatformChanges(true);
  };

  const handleSavePlatforms = () => {
    if (!accessToken) {
      toast.error("Token topilmadi.");
      return;
    }

    const hasIncompleteRow = platformCredentials.some(
      (item) =>
        !item.platform_name.trim() ||
        !item.platform_link.trim() ||
        !item.username.trim() ||
        !item.password.trim()
    );

    if (hasIncompleteRow) {
      toast.error("Har bir platforma uchun barcha maydonlarni to'ldiring.");
      return;
    }

    savePlatformsMutation.mutate(platformCredentials);
  };

  return (
    <>
      <div className="mx-auto w-full max-w-400 px-4 py-4 md:px-6">
        <div className="space-y-4">
          <FaceEnrollmentCard />
          <SurfaceCard className="overflow-hidden">
            <div className="relative">
              <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-r from-slate-100 via-white to-slate-100 dark:from-white/5 dark:via-white/[0.03] dark:to-white/5" />
              <div className="relative z-10 p-5 md:p-6">
                <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex min-w-0 items-center gap-4">
                    <button
                      type="button"
                      onClick={() => userPhotoUrl && setIsImagePreviewOpen(true)}
                      className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-slate-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                    >
                      {userPhotoUrl && !imageError ? (
                        <img
                          src={userPhotoUrl}
                          alt={displayName}
                          className="h-full w-full object-cover object-top"
                          onError={() => setImageError(true)}
                        />
                      ) : (
                        <span className="text-2xl font-bold">{initials}</span>
                      )}

                      <span className="absolute bottom-2 right-2 rounded-full border border-white/70 bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm dark:border-white/10 dark:bg-slate-900/90 dark:text-slate-200">
                        View
                      </span>
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 md:text-3xl">
                          {displayName}
                        </h1>
                        <Badge tone={user.role === "student" ? "blue" : "emerald"}>
                          {role || "Foydalanuvchi"}
                        </Badge>
                      </div>

                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Minimalistik, keng va tartibli profil sahifasi.
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <Badge tone="slate">ID: {user.id}</Badge>
                        <Badge tone="slate">Kurs: {kurs || "—"}</Badge>
                        <Badge tone="slate">Guruh: {groupPrefix || "—"}</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <ActionButton onClick={() => setIsCoursesModalOpen(true)} variant="primary">
                      <BookOpenIcon className="h-4 w-4" />
                      Kurslarni ko'rish
                    </ActionButton>

                    <ActionButton onClick={handleLogout} variant="secondary">
                      <ArrowRightOnRectangleIcon className="h-4 w-4" />
                      Xavfsiz chiqish
                    </ActionButton>
                  </div>
                </div>
              </div>
            </div>
          </SurfaceCard>

          <div className="grid gap-4 lg:grid-cols-3">
            <StatCard
              icon={user.role === "admin" ? UserGroupIcon : AcademicCapIcon}
              label={user.role === "admin" ? "Jami foydalanuvchilar" : "O'rtacha baho"}
              value={user.role === "admin" ? user.admin_summary?.total_users == null ? "—" : new Intl.NumberFormat("uz-UZ").format(user.admin_summary.total_users) : avgMark}
              hint={user.role === "admin" && user.admin_summary ? `${user.admin_summary.active_users} faol · ${user.admin_summary.students} kursant · ${user.admin_summary.teachers} o‘qituvchi` : undefined}
            />
            <StatCard
              icon={BookOpenIcon}
              label="Sertifikatli kurslar"
              value={completedCoursesCount || 0}
            />
            <StatCard
              icon={UserGroupIcon}
              label="Platformalar"
              value={platformCredentials.length}
            />
          </div>

          <SurfaceCard className="overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-white/10">
              <div className="flex flex-wrap gap-2">
                <TabButton active={activeTab === "about"} onClick={() => setActiveTab("about")}>
                  Ma'lumot
                </TabButton>
                <TabButton
                  active={activeTab === "security"}
                  onClick={() => setActiveTab("security")}
                >
                  Xavfsizlik
                </TabButton>
                <TabButton
                  active={activeTab === "platforms"}
                  onClick={() => setActiveTab("platforms")}
                >
                  Platformalar
                </TabButton>
                {user.role === "student" && <>
                  <TabButton active={activeTab === "assignments"} onClick={() => setActiveTab("assignments")}>Yuborilgan vazifalar</TabButton>
                  <TabButton active={activeTab === "materials"} onClick={() => setActiveTab("materials")}>Yuborilgan materiallar</TabButton>
                </>}
              </div>
            </div>

            <div className="p-5 md:p-6">
              {user.role === "student" && (activeTab === "assignments" || activeTab === "materials") && <ProfileInbox key={activeTab} userId={user.id} kind={activeTab} />}
              {activeTab === "about" ? (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">
                      Bio data
                    </h3>
                    <p className="mt-2 max-w-5xl text-sm leading-7 text-slate-600 dark:text-slate-400">
                      Bu bo‘limda foydalanuvchining asosiy profil ma'lumotlari joylashadi.
                    </p>
                  </div>


                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <InfoTile label="Ism" value={firstName} />
                    <InfoTile label="Familiya" value={lastName} />
                    <InfoTile label="Otasining ismi" value={thirdName} />
                    <InfoTile label="Guruh" value={groupPrefix || "Ma'lumot yo'q"} />
                    <InfoTile label="Kurs" value={kurs || "Ma'lumot yo'q"} />
                    <InfoTile label="Rol" value={role || "Ma'lumot yo'q"} />
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-white/5">
                    <h4 className="text-base font-semibold text-slate-950 dark:text-slate-50">
                      Profil haqida
                    </h4>
                    <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
                      Ushbu sahifada foydalanuvchining umumiy profili, xavfsizlik bo‘limi,
                      platforma hisobi va kurslar bilan ishlash bitta katta container ichida
                      joylashtirildi.
                    </p>
                  </div>
                </div>
              ) : null}

              {activeTab === "security" ? (
                <div className="max-w-5xl space-y-5">
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">
                      Hemis access
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
                      Hemis ID tasdiqlangandan keyin ko‘rinadi. Shu yerdan ko‘rib va nusxalab
                      olish mumkin.
                    </p>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-white/5">
                      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
                        <IdentificationIcon className="h-5 w-5" />
                      </div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                        Hemis ID
                      </p>
                      <p className="mt-2 break-all text-2xl font-bold tracking-wide text-slate-950 dark:text-slate-50">
                        {revealedHemisId || "Yashirin"}
                      </p>
                    </div>

                    <div className="grid gap-3">
                      <ActionButton onClick={() => setIsVerifyModalOpen(true)} variant="primary">
                        <LockClosedIcon className="h-4 w-4" />
                        Tasdiqlash
                      </ActionButton>

                      <ActionButton
                        onClick={handleCopyHemisId}
                        disabled={!revealedHemisId}
                        variant="secondary"
                      >
                        <ClipboardDocumentIcon className="h-4 w-4" />
                        Nusxalash
                      </ActionButton>
                    </div>
                  </div>
                </div>
              ) : null}

              {activeTab === "platforms" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">
                        Platforma ma'lumotlari
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                        Platforma link, login va parollar shu bo‘limda boshqariladi.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <ActionButton onClick={handleAddPlatform} variant="secondary">
                        <PlusIcon className="h-4 w-4" />
                        Platforma qo'shish
                      </ActionButton>

                      <ActionButton
                        onClick={handleSavePlatforms}
                        disabled={!hasPlatformChanges || savePlatformsMutation.isPending}
                        variant="primary"
                      >
                        Saqlash
                      </ActionButton>
                    </div>
                  </div>

                  {platformCredentials.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                      Hozircha platforma qo‘shilmagan.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {platformCredentials.map((item, index) => (
                        <div
                          key={item.id || index}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5"
                        >
                          <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                                Platform {String(index + 1).padStart(2, "0")}
                              </p>
                              <h4 className="mt-1 text-base font-semibold text-slate-950 dark:text-slate-50">
                                {item.platform_name || "Yangi platforma"}
                              </h4>
                            </div>

                            <ActionButton
                              onClick={() => handleRemovePlatform(index)}
                              variant="danger"
                              className="px-3.5 py-2"
                            >
                              <TrashIcon className="h-4 w-4" />
                              O‘chirish
                            </ActionButton>
                          </div>

                          <div className="grid gap-3 xl:grid-cols-2 2xl:grid-cols-4">
                            <FormField
                              label="Platforma nomi"
                              value={item.platform_name}
                              onChange={(e) =>
                                handlePlatformFieldChange(index, "platform_name", e.target.value)
                              }
                              placeholder="Masalan: HEMIS"
                            />

                            <FormField
                              label="Platforma havolasi"
                              value={item.platform_link}
                              onChange={(e) =>
                                handlePlatformFieldChange(index, "platform_link", e.target.value)
                              }
                              placeholder="https://..."
                            />

                            <FormField
                              label="Login / Username"
                              value={item.username}
                              onChange={(e) =>
                                handlePlatformFieldChange(index, "username", e.target.value)
                              }
                              placeholder="username"
                            />

                            <FormField
                              label="Parol"
                              type={visiblePasswords[index] ? "text" : "password"}
                              value={item.password}
                              onChange={(e) =>
                                handlePlatformFieldChange(index, "password", e.target.value)
                              }
                              placeholder="••••••••"
                              rightSlot={
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords((currentVisibility) => ({
                                      ...currentVisibility,
                                      [index]: !currentVisibility[index],
                                    }))
                                  }
                                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
                                >
                                  {visiblePasswords[index] ? (
                                    <EyeSlashIcon className="h-4.5 w-4.5" />
                                  ) : (
                                    <EyeIcon className="h-4.5 w-4.5" />
                                  )}
                                </button>
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </SurfaceCard>
        </div>
      </div>

      {isImagePreviewOpen && userPhotoUrl ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm"
          onClick={() => setIsImagePreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsImagePreviewOpen(false)}
            className="absolute right-6 top-6 rounded-full border border-white/10 bg-white/10 p-3 text-white transition hover:bg-white/20"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>

          <div
            className="max-h-[90vh] max-w-[90vw] overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <img
              src={userPhotoUrl}
              alt={displayName}
              className="max-h-[90vh] w-auto object-contain"
            />
          </div>
        </div>
      ) : null}

      <ProfileCoursesModal
        completedCoursesCount={completedCoursesCount}
        courses={courses}
        coursesError={coursesError}
        isCoursesError={isCoursesError}
        isCoursesLoading={isCoursesLoading}
        isOpen={isCoursesModalOpen}
        onClose={() => setIsCoursesModalOpen(false)}
        onOpenCourse={(course) => {
          if (course.is_blocked) return;

          if (!course.category) {
            navigate("/categories");
            setIsCoursesModalOpen(false);
            return;
          }

          navigate(`/categories/courses/${course.category}/videos/${course.id}`);
          setIsCoursesModalOpen(false);
        }}
      />

      <StudentVerifyModal
        isOpen={isVerifyModalOpen}
        student={user}
        revealedHemisId={revealedHemisId}
        onClose={() => setIsVerifyModalOpen(false)}
        onVerified={({ hemisId: verifiedHemisId }) => {
          setRevealedHemisId(verifiedHemisId);
        }}
      />
    </>
  );
}

export default Profile;
