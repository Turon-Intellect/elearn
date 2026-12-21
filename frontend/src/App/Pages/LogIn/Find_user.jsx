import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowPathIcon,
  IdentificationIcon,
  MagnifyingGlassIcon,
  UserCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useDebouncedValue } from "../../../Hooks/useDebouncedValue";
import StudentsService, {
  normalizeStudentApiError,
} from "../../../services/Students.service";
import StudentCard from "../../Companents/Students/StudentCard";
import StudentVerifyModal from "../../Companents/Students/StudentVerifyModal";
import { kursOptions } from "../../Companents/Students/studentShared";

export default function FindUserModal({ isOpen, onClose, onSelectUser }) {
  const searchInputRef = useRef(null);

  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [kurs, setKurs] = useState("");
  const [imageErrors, setImageErrors] = useState({});
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [revealedStudentIds, setRevealedStudentIds] = useState({});

  const trimmedSearch = search.trim();
  const trimmedGroup = group.trim();
  const hasFilters = trimmedSearch.length >= 2 || Boolean(trimmedGroup) || Boolean(kurs);
  const debouncedSearch = useDebouncedValue(trimmedSearch, 350);
  const debouncedGroup = useDebouncedValue(trimmedGroup, 350);
  const debouncedKurs = useDebouncedValue(kurs, 350);
  const handleClose = useCallback(() => {
    setSearch("");
    setGroup("");
    setKurs("");
    setImageErrors({});
    setSelectedStudent(null);
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleEscape = (event) => {
      if (event.key === "Escape") handleClose();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [handleClose, isOpen]);

  const studentsQuery = useQuery({
    queryKey: ["publicStudents", debouncedSearch, debouncedGroup, debouncedKurs],
    enabled: isOpen && hasFilters,
    retry: false,
    queryFn: ({ signal }) =>
      StudentsService.fetchStudents(
        {
          search: debouncedSearch,
          group: debouncedGroup,
          kurs: debouncedKurs,
        },
        signal,
      ),
  });

  const students = Array.isArray(studentsQuery.data) ? studentsQuery.data : [];

  const handleReset = () => {
    setSearch("");
    setGroup("");
    setKurs("");
    setImageErrors({});
    setSelectedStudent(null);
    searchInputRef.current?.focus();
  };

  const handleCopy = async (hemisId, shouldNotifyMissing = true) => {
    if (!hemisId) {
      if (shouldNotifyMissing) {
        toast.error("HEMIS ID hali ochilmadi.");
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(String(hemisId));
      toast.success("HEMIS ID nusxalandi.");
    } catch {
      toast.error("Nusxalab bo'lmadi.");
    }
  };

  const queryError = studentsQuery.error
    ? normalizeStudentApiError(
        studentsQuery.error,
        "Talabalar ro'yxatini olib bo'lmadi.",
      ).detail
    : "";

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[140] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="HEMIS ID qidiruvini yopish"
        onClick={handleClose}
        className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="find-hemis-id-title"
        className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden rounded-t-[2rem] border border-white/10 bg-white shadow-2xl dark:bg-slate-950 sm:h-[92dvh] sm:max-h-[900px] sm:max-w-6xl sm:rounded-[2rem] sm:border-slate-200 dark:sm:border-slate-800"
      >
        <div className="border-b border-slate-200 bg-white/90 px-4 py-4 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/90 sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                Login ichidagi qidiruv
              </p>
              <h2
                id="find-hemis-id-title"
                className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl"
              >
                Talabalar kartalari
              </h2>
              <p className="mt-2 max-w-2xl text-sm font-medium text-slate-600 dark:text-slate-400">
                HEMIS ID public ro'yxatda yashirin. O'zingizni toping, tug'ilgan
                kunning faqat KUN qismini kiriting, keyin HEMIS ID ni ko'ring,
                nusxalang yoki loginga qo'ying.
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="rounded-2xl border border-slate-200 bg-white p-3 text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>

          <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_180px_180px_auto]">
            <label className="relative block">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ism yoki familiya"
                className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-12 pr-4 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-white"
              />
            </label>

            <input
              value={group}
              onChange={(event) => setGroup(event.target.value.replace(/[^\d-]/g, ""))}
              placeholder="Guruh"
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-white"
            />

            <select
              value={kurs}
              onChange={(event) => setKurs(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-white"
            >
              <option value="">Kurs tanlang</option>
              {kursOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleReset}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-sm font-extrabold text-slate-700 transition-all hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Tozalash
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {kursOptions.map((item) => {
              const isActive = kurs === item;

              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setKurs(isActive ? "" : item)}
                  className={`rounded-full px-3.5 py-2 text-xs font-extrabold transition-all ${
                    isActive
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-white"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 py-4 dark:bg-[#020617] sm:px-6 sm:py-6">
          {!hasFilters ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-300 bg-white px-6 text-center dark:border-slate-700 dark:bg-slate-950/70">
              <IdentificationIcon className="h-12 w-12 text-amber-500 dark:text-amber-400" />
              <h3 className="mt-5 text-2xl font-extrabold text-slate-900 dark:text-white">
                Qidiruvni boshlang
              </h3>
              <p className="mt-3 max-w-xl text-sm font-medium leading-6 text-slate-600 dark:text-slate-400">
                Kamida 2 ta harf kiriting yoki `guruh` va `kurs` filteridan
                foydalaning. Karta ichida HEMIS ID default holatda ko'rinmaydi, uni
                alohida tasdiqlash orqali olasiz.
              </p>
            </div>
          ) : studentsQuery.isLoading ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-[2rem] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70">
              <ArrowPathIcon className="h-9 w-9 animate-spin text-slate-500 dark:text-slate-300" />
              <p className="mt-4 text-sm font-semibold text-slate-600 dark:text-slate-400">
                Talabalar qidirilmoqda...
              </p>
            </div>
          ) : queryError ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-[2rem] border border-red-200 bg-red-50 px-6 text-center dark:border-red-500/30 dark:bg-red-500/10">
              <h3 className="text-xl font-extrabold text-red-600 dark:text-red-300">
                Xatolik yuz berdi
              </h3>
              <p className="mt-3 text-sm font-semibold text-red-500 dark:text-red-200">
                {queryError}
              </p>
            </div>
          ) : students.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {students.map((student) => {
                const revealedHemisId = revealedStudentIds[student.id] || "";

                return (
                  <StudentCard
                    key={student.id}
                    student={student}
                    hemisId={revealedHemisId}
                    canCopy={Boolean(revealedHemisId)}
                    hasImageError={Boolean(imageErrors[student.id])}
                    onImageError={() =>
                      setImageErrors((current) => ({
                        ...current,
                        [student.id]: true,
                      }))
                    }
                    onVerify={() => setSelectedStudent(student)}
                    onCopy={() => handleCopy(revealedHemisId)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex h-full min-h-65 flex-col items-center justify-center rounded-4xl border border-dashed border-slate-300 bg-white px-6 text-center dark:border-slate-700 dark:bg-slate-950/70">
              <UserCircleIcon className="h-14 w-14 text-slate-400 dark:text-slate-500" />
              <h3 className="mt-5 text-2xl font-extrabold text-slate-900 dark:text-white">
                Natija topilmadi
              </h3>
              <p className="mt-3 max-w-xl text-sm font-medium leading-6 text-slate-600 dark:text-slate-400">
                Qidiruv matnini o'zgartiring yoki `guruh` va `kurs` filterlarini
                almashtirib ko'ring. HEMIS ID faqat tasdiqlang qilingandan keyin ko'rinadi.
              </p>
            </div>
          )}
        </div>
      </div>

      {selectedStudent ? (
        <StudentVerifyModal
          key={selectedStudent.id}
          isOpen
          student={selectedStudent}
          revealedHemisId={revealedStudentIds[selectedStudent.id] || ""}
          onClose={() => setSelectedStudent(null)}
          onVerified={({ studentId, hemisId }) => {
            setRevealedStudentIds((current) => ({
              ...current,
              [studentId]: hemisId,
            }));
          }}
          onApplyHemis={({ student }) => {
            onSelectUser?.(student);
            handleClose();
          }}
          showApplyButton
          allowPasswordChange={false}
          applyButtonLabel="Loginga qo'yish"
        />
      ) : null}
    </div>
  );
}
