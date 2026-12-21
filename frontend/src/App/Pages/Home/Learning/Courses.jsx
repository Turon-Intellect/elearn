import { useContext, useEffect, useState } from "react";
import { useGetCourses } from "../../../../Hooks/useGetCourses";
import { useNavigate, useParams } from "react-router-dom";
import { CatContext } from "../../../../Context/CatId/CatContext";
import { SortContext } from "../../../../Context/Sort/SortContext";
import { CoursesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";

const pagePanelClassName =
  "overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]";

const getCourseCardClassName = (isBlocked) =>
  `group relative flex h-full min-h-[32rem] flex-col overflow-hidden rounded-[1.35rem] border border-[#e5e7eb] bg-white shadow-sm transition-all duration-300 dark:border-slate-800 dark:bg-slate-950/80 ${
    isBlocked
      ? "cursor-not-allowed opacity-75 grayscale"
      : "cursor-pointer hover:-translate-y-1 hover:border-sky-200 hover:shadow-[0_22px_55px_rgba(15,23,42,0.10)] dark:hover:border-sky-500/30 dark:hover:shadow-[0_22px_55px_rgba(2,6,23,0.32)]"
  }`;

const getCourseButtonClassName = (isBlocked, isCompleted) => {
  const baseClassName =
    "mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold transition-all duration-300 active:scale-[0.98]";

  if (isBlocked) {
    return `${baseClassName} cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500`;
  }

  if (isCompleted) {
    return `${baseClassName} bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400`;
  }

  return `${baseClassName} bg-slate-900 text-white hover:bg-sky-500 dark:bg-white dark:text-slate-950 dark:hover:bg-sky-400 dark:hover:text-white`;
};

const formatTeacherName = (teacher) => {
  const firstName = teacher?.first_name || "";
  const lastName = teacher?.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim();
  return fullName || "Noma'lum o'qituvchi";
};

function Courses() {
  const { state: state1 } = useContext(CatContext);
  const { id } = useParams();
  const { data, isLoading, isError, error } = useGetCourses(state1 ? state1 : id);
  const navigate = useNavigate();
  const { state: state2 } = useContext(SortContext);
  const [sortedData, setSortedData] = useState();

  useEffect(() => {
    if (!state2 || !Array.isArray(data)) {
      setSortedData(undefined);
      return;
    }

    const sorted = [...data].sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
    );
    setSortedData(sorted);
  }, [data, state2]);

  if (isLoading) return <CoursesSkeleton />;

  if (isError) {
    return (
      <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-slate-100">
        <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
          <div className={`${pagePanelClassName} p-6`}>
            <p className="text-sm font-semibold text-rose-500">
              Error: {error.message}
            </p>
          </div>
        </main>
      </div>
    );
  }

  const handleCardClick = (courseId) => {
    navigate("videos/" + courseId);
  };

  const courses = state2 ? sortedData : data;

  return (
    <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-slate-100">
      <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
        <div className={pagePanelClassName}>
          <div className="flex flex-col gap-4 border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between md:px-6">
            <button
              onClick={() => navigate("/categories")}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#e5e7eb] bg-white text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
              title="Kafedralarga qaytish"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2.2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5L8.25 12l7.5-7.5"
                />
              </svg>
            </button>

            <div className="flex items-center gap-2 md:justify-end">
              <span className="block h-4 w-1 rounded-full bg-cyan-400" />
              <h1 className="text-[1.95rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                Kurslar
              </h1>
            </div>
          </div>
        </div>

        {courses?.length > 0 ? (
          <div className="mt-6 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {courses.map((course) => {
              const formattedRating = (
                Math.floor((course.average_rating || 0) * 10) / 10
              ).toFixed(1);
              const starsCount = Math.round(course.average_rating || 0);
              const isBlocked = Boolean(course.is_blocked);
              const isCompleted = Boolean(course.has_certificate);
              const teachers = Array.isArray(course.teachers) ? course.teachers : [];

              return (
                <div
                  key={course.id}
                  onClick={() => !isBlocked && handleCardClick(course.id)}
                  className={getCourseCardClassName(isBlocked)}
                >
                  {isBlocked ? (
                    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-white/40 backdrop-blur-[2px] dark:bg-slate-950/40">
                      <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500 text-white shadow-lg shadow-rose-500/20">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="h-7 w-7"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                          />
                        </svg>
                      </div>
                      <span className="rounded-xl bg-rose-500 px-3 py-1 text-sm font-semibold text-white shadow-md">
                        Soon
                      </span>
                    </div>
                  ) : null}

                  <div className="p-3.5 pb-0">
                    <div className="relative h-44 overflow-hidden rounded-[1rem] bg-slate-100 dark:bg-slate-900">
                      <img
                        src={course.img}
                        alt={course.title}
                        className={`h-full w-full object-cover transition-transform duration-700 ${
                          !isBlocked ? "group-hover:scale-105" : ""
                        }`}
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-slate-950/35 via-slate-950/5 to-transparent" />
                    </div>
                  </div>

                  <div className="flex grow flex-col justify-between px-5 pb-5 pt-4">
                    <div>
                      <h3
                        className={`line-clamp-2 text-lg font-semibold leading-snug text-slate-900 transition-colors duration-300 dark:text-white ${
                          !isBlocked
                            ? "group-hover:text-sky-600 dark:group-hover:text-sky-300"
                            : ""
                        }`}
                      >
                        {course.title}
                      </h3>

                      <div className="mt-4 rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                          Teachers
                        </p>
                        <div className="mt-1.5 space-y-1">
                          {teachers.length > 0 ? (
                            teachers.map((teacher, index) => (
                              <p
                                key={`${course.id}-teacher-${index}`}
                                className="line-clamp-1 text-sm font-semibold text-slate-700 dark:text-slate-200"
                              >
                                {formatTeacherName(teacher)}
                              </p>
                            ))
                          ) : (
                            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                              Teacher ma'lumoti yo'q
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="my-4 h-px w-full bg-[#eef2f7] dark:bg-slate-800" />

                      <p className="line-clamp-3 text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
                        {course.small_description}
                      </p>
                    </div>

                    <div>
                      <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-0.5">
                          {[...Array(5)].map((_, index) => (
                            <svg
                              key={index}
                              className={`h-4 w-4 ${
                                index < starsCount
                                  ? "fill-amber-400 text-amber-400"
                                  : "fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700"
                              } transition-colors duration-300`}
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                            >
                              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                            </svg>
                          ))}
                        </div>
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          {course.average_rating > 0 ? formattedRating : "0.0"}
                        </span>
                      </div>

                      <button
                        disabled={isBlocked}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (!isBlocked) handleCardClick(course.id);
                        }}
                        className={getCourseButtonClassName(isBlocked, isCompleted)}
                      >
                        {isBlocked
                          ? "Bloklangan"
                          : isCompleted
                            ? "Qayta ko`rish"
                            : "Videolarga o`tish"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className={`${pagePanelClassName} mt-6 flex w-full flex-col items-center justify-center py-16`}
          >
            <h2 className="text-xl font-semibold text-slate-500 dark:text-slate-400">
              No courses found...
            </h2>
          </div>
        )}
      </main>
    </div>
  );
}

export default Courses;
