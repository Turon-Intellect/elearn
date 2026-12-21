import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserCircleIcon } from "@heroicons/react/24/outline";
import MediaPreviewModal from "../../../../Companents/Media/MediaPreviewModal.jsx";
import { buildCertificateLeaderPath } from "../dashboardUtils";

function TopCertificate({ dashboardQuery }) {
  const navigate = useNavigate();
  const [openedMedia, setOpenedMedia] = useState(null);
  const students =
    dashboardQuery?.student_leaderboard?.top_students_by_certificates?.slice(0, 10) ?? [];

  return (
    <>
      <div className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
        <div className="flex items-center justify-between px-6 pb-4 pt-5">
          <div className="flex items-center gap-2">
            <span className="block h-5 w-1 rounded-full bg-cyan-400" />
            <h2 className="text-base font-semibold text-gray-700 dark:text-slate-200">
              Eng ko'p sertifikat olganlar
            </h2>
          </div>

          <p className="text-sm font-medium text-amber-600 dark:text-amber-300">Top 10</p>
        </div>

        <div className="dashboard-scrollbar min-h-0 flex-1 overflow-y-auto">
          {students.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#8b95a7] dark:text-slate-400">
              Ma'lumot topilmadi
            </div>
          ) : (
            students.map((student, index) => (
              <div
                key={student.student_id ?? index}
                role="button"
                tabIndex={0}
                onClick={() => navigate(buildCertificateLeaderPath(student))}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  navigate(buildCertificateLeaderPath(student));
                }}
                className="flex cursor-pointer items-start gap-4 border-t border-[#eef2f7] px-6 py-4 transition hover:bg-[#fafbfd] dark:border-slate-800 dark:hover:bg-slate-900/80"
              >
                <div className="flex shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-sm font-bold dark:bg-indigo-500/10">
                  {student?.image ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenedMedia({
                          rasm: student.image,
                          title: student?.student_name || "Talaba rasmi",
                        });
                      }}
                      className="cursor-zoom-in"
                      aria-label={`${student?.student_name || "Talaba"} rasmini kattalashtirish`}
                    >
                      <img
                        src={student.image}
                        alt={student?.student_name || "Talaba"}
                        className="h-10 w-10 rounded-sm object-cover object-top"
                      />
                    </button>
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center">
                      <UserCircleIcon className="h-8 w-8 text-[#94a3b8] dark:text-slate-500" />
                    </div>
                  )}
                </div>

                <div className="w-full space-y-1">
                  <h3 className="text-sm font-medium leading-5 text-gray-700 dark:text-slate-200">
                    {student?.student_name || "Noma'lum"}
                  </h3>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-700 dark:text-slate-300">
                      {student?.group?.name?.slice(0, 3) || "-"} - guruh
                    </p>

                    <p className="rounded-md bg-green-50 px-2.5 py-1 text-[12px] font-semibold text-[#22c55e] dark:bg-emerald-500/10 dark:text-emerald-300">
                      {student?.certificates_count ?? 0} ta sertifikat
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <MediaPreviewModal media={openedMedia} onClose={() => setOpenedMedia(null)} />
    </>
  );
}

export default TopCertificate;
