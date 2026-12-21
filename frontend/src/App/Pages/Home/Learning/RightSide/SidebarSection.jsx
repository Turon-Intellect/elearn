import React, { useContext, useState } from "react";
import SidebarVideoItem from "./SidebarVideoItem";
import { useNavigate } from "react-router-dom";
import { MyTestContext } from "../../../../../Context/Test/TestContext";
import CourseQuizResultModal from "../Test/CourseQuizResultModal.jsx";

const SidebarSection = ({
  section,
  index,
  isOpen,
  onToggle,
  selectedVideo,
  setSelectedVideo,
}) => {
  const { dispatch } = useContext(MyTestContext);
  const navigate = useNavigate();
  const [showResultModal, setShowResultModal] = useState(false);

  const quiz = section?.quiz;
  const userResult = quiz?.user_result;
  const isLocked = !quiz?.is_accessible;

  const startQuiz = () => {
    dispatch({
      type: "setValue",
      payload: {
        ...quiz,
        mode: "section",
        title: quiz?.title || section?.title || "Mavzu testi",
        course_title: section?.title || "Kurs testi",
        section_id: section?.id,
        time_limit_minutes: quiz?.time_limit_minutes ?? quiz?.time_limit ?? null,
        contextLabel: "Kurs testi",
        primaryLabel: "Kursga qaytish",
      },
    });
    navigate("/test");
    setShowResultModal(false);
  };

  const handleQuizClick = (event) => {
    event.stopPropagation();
    if (isLocked) return;

    if (userResult) {
      setShowResultModal(true);
      return;
    }

    startQuiz();
  };

  return (
    <>
      <div
        className={`group/section overflow-hidden rounded-[1.15rem] border transition-all duration-300 ${
          isOpen
            ? "border-sky-200 bg-white shadow-sm dark:border-sky-500/35 dark:bg-slate-900/80"
            : "border-[#e5e7eb] bg-[#fbfcfe] hover:border-sky-200 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-sky-500/35 dark:hover:bg-slate-900/80"
        }`}
      >
        <button
          onClick={onToggle}
          className={`flex w-full items-center justify-between gap-3 p-3.5 transition-colors duration-300 ${
            isOpen ? "bg-slate-900 dark:bg-slate-800/80" : "hover:bg-white dark:hover:bg-slate-800/60"
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors duration-300 ${
                isOpen
                  ? "border-white/40 text-white"
                  : "border-sky-500/20 text-sky-600 dark:text-sky-300"
              }`}
            >
              {(index + 1).toString().padStart(2, "0")}
            </div>
            <span
              className={`text-left text-sm font-semibold transition-colors duration-300 ${
                isOpen ? "text-white" : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {section.title}
            </span>
          </div>

          <div className={`transition-transform duration-500 ease-in-out ${isOpen ? "rotate-180" : ""}`}>
            <svg
              className={`h-5 w-5 ${isOpen ? "text-white" : "text-slate-500"}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2.5"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </button>

        <div
          className={`grid transition-all duration-500 ease-in-out ${
            isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="space-y-2 border-t border-[#eef2f7] bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/70">
              {section.videos.map((video) => (
                <SidebarVideoItem
                  key={video.id}
                  video={video}
                  sectionIsBlocked={section.is_blocked}
                  selectedVideo={selectedVideo}
                  onSelect={setSelectedVideo}
                />
              ))}

              {quiz ? (
                <div
                  onClick={handleQuizClick}
                  className={`group/item relative flex items-center justify-between rounded-xl border p-3 transition-all duration-300 ${
                    isLocked
                      ? "cursor-not-allowed border-[#e5e7eb] bg-slate-100 opacity-60 grayscale dark:border-slate-800 dark:bg-slate-900/60"
                      : "cursor-pointer border-[#e5e7eb] bg-[#fbfcfe] hover:border-sky-200 hover:bg-white dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-sky-500/35 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-500 ${
                        isLocked
                          ? "bg-gray-200 text-gray-400 dark:bg-slate-700 dark:text-slate-500"
                          : "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
                      }`}
                    >
                      {isLocked ? (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="h-5 w-5"
                        >
                          <path
                            fillRule="evenodd"
                            d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3c0-2.9-2.35-5.25-5.25-5.25Zm3.75 8.25v-3a3.75 3.75 0 1 0-7.5 0v3h7.5Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="h-5 w-5"
                        >
                          <path
                            fillRule="evenodd"
                            d="M9.75 6.75h-3.75a.75.75 0 0 1-.75-.75v-2.25a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 .75.75v2.25a.75.75 0 0 1-.75.75h-3.75v7.896c0 .82.37 1.62.984 2.138l2.236 1.886a.75.75 0 1 1-.96 1.134l-2.236-1.886a1.75 1.75 0 0 0-2.26 0l-2.236 1.886a.75.75 0 1 1-.96-1.134l2.236-1.886a3.25 3.25 0 0 1 .984-2.138V6.75Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </div>

                    <div className="flex flex-col">
                      <span className="text-xs font-semibold leading-tight text-slate-600 dark:text-slate-300">
                        Mavzu yuzasidan test
                      </span>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                          {quiz.questions?.length || 0} ta test
                        </span>
                        {userResult && !isLocked ? (
                          <span
                            className={`rounded px-1.5 text-[9px] font-semibold ${
                              userResult.is_passed
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            }`}
                          >
                            {userResult.percent}%
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`rounded-lg border px-2 py-1 text-[9px] font-semibold ${
                      isLocked
                        ? "border-gray-200 bg-gray-50 text-gray-400 dark:border-white/10 dark:bg-slate-800"
                        : userResult
                        ? "border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300"
                        : "border-slate-200 bg-gray-50 text-slate-500 dark:border-white/10 dark:bg-slate-700"
                    }`}
                  >
                    {isLocked ? "LOCKED" : userResult ? "RESULT" : "TEST"}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <CourseQuizResultModal
        open={showResultModal}
        result={userResult}
        passPercent={quiz?.pass_percent}
        contextLabel="Kurs testi"
        title="Avvalgi urinish natijasi"
        primaryLabel="Yopish"
        onClose={() => setShowResultModal(false)}
        onPrimaryAction={() => setShowResultModal(false)}
        onRetry={startQuiz}
      />
    </>
  );
};

export default SidebarSection;


