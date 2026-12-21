import React from "react";

const formatViewCount = (count) => {
  const safeCount = Number.isFinite(count) ? Math.max(count, 0) : 0;

  if (safeCount < 1000) {
    return new Intl.NumberFormat("uz-UZ").format(safeCount);
  }

  const compactValue = Math.floor(safeCount / 100) / 10;
  const compactLabel = Number.isInteger(compactValue)
    ? compactValue.toString()
    : compactValue.toFixed(1).replace(/\.0$/, "");

  return `${compactLabel}k`;
};

const SidebarVideoItem = ({ video, sectionIsBlocked, selectedVideo, onSelect }) => {
  const isLocked = sectionIsBlocked || !video.is_accessible;
  const isActive = selectedVideo?.id === video.id;
  const isCompleted = video.user_progress?.completed_at != null;
  const viewCount = Number.isFinite(video?.views_count) ? video.views_count : 0;

  return (
    <div
      onClick={() => !isLocked && onSelect(video)}
      className={`group/item relative flex items-center justify-between rounded-xl border p-3 transition-all duration-300 ${
        isLocked
          ? "cursor-not-allowed opacity-50 grayscale"
          : "cursor-pointer"
      } ${
        isActive
          ? "border-sky-300 bg-sky-50 shadow-sm ring-1 ring-sky-200 dark:border-sky-500/45 dark:bg-sky-500/15 dark:ring-sky-500/20"
          : "border-[#e5e7eb] bg-white hover:border-sky-200 hover:bg-[#fbfcfe] dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-sky-500/35 dark:hover:bg-slate-800/70"
      }`}
    >
      <div className="flex items-center gap-4">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-300 ${
            isActive
              ? "bg-sky-500 text-white shadow-sm"
              : isCompleted
                ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-300"
          }`}
        >
          {isLocked ? (
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6z" />
            </svg>
          ) : isCompleted ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className={`w-4 h-4 ${isActive ? "animate-pulse" : ""}`} fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </div>

        <div className="flex flex-col">
          <span
            className={`text-xs font-semibold leading-tight ${
              isActive
                ? "text-sky-700 dark:text-sky-300"
                : "text-slate-600 dark:text-slate-300"
            } ${
              isCompleted && !isActive
                ? "text-slate-500 line-through decoration-slate-300"
                : ""
            }`}
          >
            {video.title}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400">
              {isCompleted ? "Ko'rildi" : "Video Dars"}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-semibold ${
                isActive
                  ? "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-300"
                  : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              }`}
            >
              <svg
                className="h-3 w-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.458 12C3.732 7.943 7.523 5 12 5s8.268 2.943 9.542 7c-1.274 4.057-5.065 7-9.542 7S3.732 16.057 2.458 12Z"
                />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <span>{formatViewCount(viewCount)}</span>
            </span>
            {isActive && (
              <span className="flex h-1.5 w-1.5 animate-ping rounded-full bg-sky-500"></span>
            )}
          </div>
        </div>
      </div>

      {isCompleted && !isActive && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-semibold text-emerald-600 dark:text-emerald-300">
          Ko`rildi
        </div>
      )}
    </div>
  );
};

export default SidebarVideoItem;


