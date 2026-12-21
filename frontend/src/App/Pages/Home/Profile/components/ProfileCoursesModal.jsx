import { XMarkIcon } from "@heroicons/react/24/outline";

import { ProfileCoursesSkeleton } from "../../../../Companents/Skeleton/Skeleton.jsx";
import {
  formatTeacherName,
  getCourseVisualState,
  resolveImageUrl,
} from "../profileUtils.js";

function CourseRating({ averageRating }) {
  const formattedRating = (Math.floor((averageRating || 0) * 10) / 10).toFixed(1);
  const starsCount = Math.round(averageRating || 0);

  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/70">
      <p className="text-[10px] font-semibold text-slate-500">Reyting</p>
      <div className="mt-1 flex items-center gap-1">
        {[...Array(5)].map((_, index) => (
          <svg
            key={index}
            className={`h-4 w-4 ${
              index < starsCount
                ? "fill-yellow-400 text-yellow-400"
                : "fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700"
            }`}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
          >
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        ))}
        <span className="ml-1 text-[13px] font-semibold text-slate-600 dark:text-slate-400">
          {averageRating > 0 ? formattedRating : "0.0"}
        </span>
      </div>
    </div>
  );
}

function CourseCard({ course, onOpen }) {
  const { isBlocked, isCompleted, isProgress, progressPercent } =
    getCourseVisualState(course);
  const courseImageUrl = resolveImageUrl(course.img);
  const teachers = Array.isArray(course.teachers) ? course.teachers : [];

  return (
    <article
      onClick={() => !isBlocked && onOpen(course)}
      className={`w-full rounded-2xl border bg-white p-4 transition-all duration-300 md:p-5 ${
        isBlocked
          ? "cursor-not-allowed border-slate-200 opacity-80 grayscale dark:border-slate-700 dark:bg-slate-800/35"
          : isCompleted
            ? "cursor-pointer border-emerald-200 shadow-sm hover:border-emerald-300 hover:shadow-lg dark:border-emerald-500/30 dark:bg-slate-800/35 dark:hover:border-emerald-400"
            : isProgress
              ? "cursor-pointer border-blue-200 shadow-sm hover:border-blue-400 hover:shadow-lg dark:border-blue-500/30 dark:bg-slate-800/35 dark:hover:border-blue-400"
              : "cursor-pointer border-slate-200 shadow-sm hover:border-blue-400 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800/35 dark:hover:border-blue-500/70"
      }`}
    >
      <div className="grid w-full items-start gap-4 sm:grid-cols-[96px_minmax(0,1fr)] lg:grid-cols-[96px_minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
        <div className="h-24 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 sm:w-24">
          {courseImageUrl ? (
            <img
              src={courseImageUrl}
              alt={course.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center px-2 text-center">
              <span className="line-clamp-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                Rasm yo'q
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h4 className="truncate text-base font-semibold text-slate-900 dark:text-white md:text-lg">
              {course.title}
            </h4>

            {isBlocked ? (
              <span className="rounded-full bg-red-500 px-2.5 py-1 text-[10px] font-semibold text-white">
                Tez orada
              </span>
            ) : null}

            {isProgress && !isBlocked ? (
              <span className="rounded-full bg-blue-500 px-2.5 py-1 text-[10px] font-semibold text-white">
                Jarayon {progressPercent}%
              </span>
            ) : null}
          </div>

          <p className="line-clamp-2 text-xs font-medium leading-relaxed text-slate-600 dark:text-slate-400">
            {course.small_description || "Tavsif mavjud emas"}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 px-3 py-2 text-left dark:bg-slate-900/70">
          <p className="text-[10px] font-semibold text-slate-500">O'qituvchilar</p>
          <div className="mt-1 space-y-1">
            {teachers.length > 0 ? (
              teachers.map((teacher, index) => (
                <p
                  key={`${course.id}-modal-teacher-${index}`}
                  className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {formatTeacherName(teacher)}
                </p>
              ))
            ) : (
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                O'qituvchi ma'lumoti yo'q
              </p>
            )}
          </div>
        </div>

        <CourseRating averageRating={course.average_rating} />

        <button
          type="button"
          disabled={isBlocked}
          onClick={(event) => {
            event.stopPropagation();
            if (!isBlocked) onOpen(course);
          }}
          className={`w-full rounded-xl px-5 py-3 text-sm font-semibold transition-all lg:w-auto ${
            isBlocked
              ? "cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-500"
              : isCompleted
                ? "bg-emerald-600 text-white ring-2 ring-emerald-400 shadow-[0_0_0_4px_rgba(16,185,129,0.2)] hover:bg-emerald-700 active:scale-[0.96] dark:bg-emerald-500 dark:text-slate-950 dark:ring-emerald-400 dark:shadow-[0_0_0_4px_rgba(16,185,129,0.28)] dark:hover:bg-emerald-400 dark:hover:text-slate-950"
                : isProgress
                  ? "bg-blue-600 text-white ring-2 ring-blue-300 shadow-[0_0_0_4px_rgba(59,130,246,0.18)] hover:bg-blue-700 active:scale-[0.96] dark:bg-blue-500 dark:ring-blue-400 dark:shadow-[0_0_0_4px_rgba(59,130,246,0.24)] dark:hover:bg-blue-400 dark:hover:text-slate-950"
                  : "bg-slate-900 text-white hover:bg-blue-600 active:scale-[0.96] dark:bg-white dark:text-slate-900 dark:hover:bg-blue-500 dark:hover:text-white"
          }`}
        >
          {isBlocked
            ? "Bloklangan"
            : isCompleted
              ? "Tugatildi - Qayta ko'rish"
              : isProgress
                ? "Davom ettirish"
                : "Videolarga o'tish"}
        </button>
      </div>
    </article>
  );
}

export default function ProfileCoursesModal({
  completedCoursesCount,
  courses,
  coursesError,
  isCoursesError,
  isCoursesLoading,
  isOpen,
  onClose,
  onOpenCourse,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Kurslar oynasini yopish"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
      />

      <div className="relative z-10 flex h-[92vh] w-full max-w-[1600px] flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-[#f8fafc] shadow-2xl dark:border-slate-700 dark:bg-[#020617]">
        <div className="flex items-start justify-between gap-6 border-b border-slate-200 px-6 py-5 dark:border-slate-800 md:px-8">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-500">
              Profile ichidagi kurslar
            </p>
            <h3 className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">
              Barcha Kurslar
            </h3>
            <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
              Jami: {courses.length} ta | Tugatilgan:{" "}
              <span className="text-emerald-600 dark:text-emerald-400">
                {completedCoursesCount}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 bg-white p-3 text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 md:px-8">
          {isCoursesLoading ? (
            <ProfileCoursesSkeleton />
          ) : isCoursesError ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-lg font-semibold text-red-500">
                Xatolik: {coursesError?.message || "Ma'lumot olinmadi"}
              </p>
            </div>
          ) : courses.length > 0 ? (
            <div className="flex flex-col gap-3">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} onOpen={onOpenCourse} />
              ))}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center">
              <h4 className="text-2xl font-semibold italic text-slate-500">
                Kurslar topilmadi...
              </h4>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
