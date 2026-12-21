import { useState } from "react";
import { ChevronDownIcon, XMarkIcon } from "@heroicons/react/24/outline";
import MediaPreviewModal from "../../../../Companents/Media/MediaPreviewModal.jsx";

function Courseprog({ dashboardQuery }) {
  const courses = dashboardQuery?.all_courses_stats ?? dashboardQuery?.courses ?? [];

  const [selectedCourse, setSelectedCourse] = useState(null);
  const [openedUsers, setOpenedUsers] = useState({});
  const [openedMedia, setOpenedMedia] = useState(null);

  const toggleUser = (key) => {
    setOpenedUsers((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <>
      <div className="h-112 w-full overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
        <div className="flex items-center justify-between px-6 pb-4 pt-5">
          <div className="flex items-center gap-2">
            <span className="block h-5 w-[3px] rounded-full bg-cyan-400" />
            <h2 className="text-base font-semibold text-gray-700 dark:text-slate-200">
              Kurslar progressi
            </h2>
          </div>
        </div>

        <div className="dashboard-scrollbar max-h-[420px] overflow-y-auto">
          {courses.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#8b95a7] dark:text-slate-400">
              Ma'lumot topilmadi
            </div>
          ) : (
            courses.map((course, index) => {
              const finishedCount = course?.finished ?? course?.finished_users_count ?? 0;

              const inProgressCount = Math.max((course?.students_count ?? 0) - finishedCount, 0);

              return (
                <button
                  key={course?.course_id ?? index}
                  onClick={() => {
                    setSelectedCourse(course);
                    setOpenedUsers({});
                  }}
                  className="flex w-full items-center justify-between border-t border-[#eef2f7] px-6 py-4 text-left transition hover:bg-[#fafbfd] dark:border-slate-800 dark:hover:bg-slate-900/80"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <img
                      src={course?.course_img || course?.category_img || ""}
                      alt={course?.course_title || "course"}
                      className="h-14 w-14 shrink-0 rounded-sm bg-[#eef2f7] object-cover dark:bg-slate-900"
                    />

                    <div className="min-w-0">
                      <h3 className="truncate text-[16px] font-semibold text-[#1f2937] dark:text-white">
                        {course?.course_title || "Noma'lum kurs"}
                      </h3>

                      <p className="mt-1 max-w-[260px] truncate text-[12px] text-[#8b95a7] dark:text-slate-400">
                        {course?.category_title || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="ml-4 flex shrink-0 flex-col items-end gap-2">
                    <div className="text-right">
                      <p className="text-[13px] text-[#8b95a7] dark:text-slate-400">Tugatgan</p>
                      <p className="text-[20px] font-bold text-[#1f2937] dark:text-white">
                        {String(finishedCount).padStart(2, "0")}
                      </p>
                    </div>

                    <span className="rounded-md bg-[#eef6ff] px-2.5 py-1 text-[11px] font-semibold text-[#3b82f6] dark:bg-blue-500/10 dark:text-blue-300">
                      Jarayonda: {inProgressCount}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {selectedCourse ? (
        <CourseModal
          course={selectedCourse}
          openedUsers={openedUsers}
          toggleUser={toggleUser}
          onOpenImage={setOpenedMedia}
          onClose={() => {
            setSelectedCourse(null);
            setOpenedUsers({});
          }}
        />
      ) : null}

      <MediaPreviewModal media={openedMedia} onClose={() => setOpenedMedia(null)} />
    </>
  );
}

function CourseModal({ course, openedUsers, toggleUser, onClose, onOpenImage }) {
  const finishedUsers = course?.finished_users ?? [];
  const inProgressUsers = course?.in_progress_users ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_24px_60px_rgba(2,6,23,0.55)]">
        <div className="flex items-start justify-between border-b border-[#eef2f7] px-6 py-5 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <img
              src={course?.course_img || course?.category_img || ""}
              alt={course?.course_title || "course"}
              className="h-16 w-16 rounded-sm bg-[#eef2f7] object-cover dark:bg-slate-900"
            />

            <div>
              <h3 className="text-lg font-bold text-[#1f2937] dark:text-white">
                {course?.course_title || "Noma'lum kurs"}
              </h3>
              <p className="mt-1 text-sm text-[#8b95a7] dark:text-slate-400">
                {course?.category_title || "-"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#8b95a7] transition hover:bg-[#f3f4f6] hover:text-[#111827] dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-dashed border-[#e5e7eb] px-6 py-4 dark:border-slate-800 md:grid-cols-4">
          <ModalStat title="Kursantlar" value={course?.students_count ?? 0} />
          <ModalStat title="Tugatgan" value={course?.finished ?? 0} />
          <ModalStat
            title="Jarayonda"
            value={Math.max((course?.students_count ?? 0) - (course?.finished ?? 0), 0)}
          />
          <ModalStat title="Bo'limlar" value={course?.sections_count ?? 0} />
        </div>

        <div className="dashboard-scrollbar max-h-[65vh] overflow-y-auto px-6 py-5">
          <UserBlock
            title="Tugatgan foydalanuvchilar"
            users={finishedUsers}
            openedUsers={openedUsers}
            toggleUser={toggleUser}
            onOpenImage={onOpenImage}
            type="finished"
          />

          <div className="mt-8">
            <UserBlock
              title="Jarayondagi foydalanuvchilar"
              users={inProgressUsers}
              openedUsers={openedUsers}
              toggleUser={toggleUser}
              onOpenImage={onOpenImage}
              type="progress"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function UserBlock({ title, users, openedUsers, toggleUser, type, onOpenImage }) {
  return (
    <div>
      <h4 className="mb-4 text-[15px] font-bold text-[#1f2937] dark:text-white">{title}</h4>

      {users.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#dbe3ee] bg-[#fafbfd] p-6 text-sm text-[#8b95a7] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
          Ma'lumot yo'q
        </div>
      ) : (
        <div className="space-y-3">
          {users.map((user, index) => {
            const key = `${type}-${user?.user_id ?? index}`;
            const isOpen = !!openedUsers[key];

            return (
              <div
                key={key}
                className="overflow-hidden rounded-xl border border-[#eef2f7] bg-[#fbfcfe] dark:border-slate-800 dark:bg-slate-900/70"
              >
                <button
                  onClick={() => toggleUser(key)}
                  className="flex w-full items-center justify-between px-4 py-4 text-left transition hover:bg-[#f7faff] dark:hover:bg-slate-900"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (!user?.img) return;
                        onOpenImage?.({
                          rasm: user.img,
                          title: fullName(user),
                        });
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        event.stopPropagation();
                        if (!user?.img) return;
                        onOpenImage?.({
                          rasm: user.img,
                          title: fullName(user),
                        });
                      }}
                      className="h-12 w-12 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-[#eef2f7] dark:bg-slate-900"
                      aria-label={`${fullName(user)} rasmini kattalashtirish`}
                    >
                      <img
                        src={user?.img || ""}
                        alt={fullName(user)}
                        className="h-12 w-12 shrink-0 rounded-lg bg-[#eef2f7] object-cover object-top dark:bg-slate-900"
                      />
                    </div>

                    <div className="min-w-0">
                      <h5 className="truncate text-sm font-bold text-[#1f2937] dark:text-white">
                        {fullName(user)}
                      </h5>
                      <p className="mt-1 text-sm text-[#8b95a7] dark:text-slate-400">
                        {groupPrefix(user?.group?.name)}
                      </p>
                    </div>
                  </div>

                  <div className="ml-4 flex shrink-0 items-center gap-4">
                    <div className="text-right">
                      <p className="text-[12px] uppercase tracking-wide text-[#94a3b8] dark:text-slate-500">
                        Avg test
                      </p>
                      <p className="text-sm font-bold text-[#1f2937] dark:text-white">
                        {formatPercent(user?.avg_test_percent)}
                      </p>
                    </div>

                    <ChevronDownIcon
                      className={`h-5 w-5 text-[#94a3b8] transition dark:text-slate-500 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isOpen ? (
                  <div className="border-t border-[#eef2f7] px-4 py-4 dark:border-slate-800">
                    <div className="space-y-2">
                      {(user?.sections ?? []).map((section, idx) => (
                        <div
                          key={section?.section_id ?? idx}
                          className="rounded-lg border border-[#eef2f7] bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/70"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#1f2937] dark:text-white">
                                {section?.section_title || "-"}
                              </p>
                            </div>

                            <div className="shrink-0 text-right">
                              <p className="text-[12px] text-[#8b95a7] dark:text-slate-400">
                                Latest %
                              </p>
                              <p className="font-semibold text-[#1f2937] dark:text-white">
                                {formatPercent(section?.latest_percent)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3">
                            <span
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                                section?.is_passed
                                  ? "bg-[#eafaf1] text-[#22c55e] dark:bg-emerald-500/10 dark:text-emerald-300"
                                  : "bg-[#fff1f2] text-[#ef4444] dark:bg-rose-500/10 dark:text-rose-300"
                              }`}
                            >
                              {section?.is_passed ? "O'tgan" : "O'tmagan"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ModalStat({ title, value }) {
  return (
    <div className="rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/80">
      <p className="text-[12px] uppercase tracking-wide text-[#94a3b8] dark:text-slate-500">
        {title}
      </p>
      <p className="mt-2 text-xl font-bold text-[#1f2937] dark:text-white">{value}</p>
    </div>
  );
}

function fullName(user) {
  return `${user?.first_name || ""} ${user?.last_name || ""}`.trim() || "Noma'lum";
}

function groupPrefix(name) {
  return name ? String(name).slice(0, 3) : "-";
}

function formatPercent(value) {
  if (value === null || value === undefined) return "-";
  return `${Number(value).toFixed(Number(value) % 1 === 0 ? 0 : 2)}%`;
}

export default Courseprog;
