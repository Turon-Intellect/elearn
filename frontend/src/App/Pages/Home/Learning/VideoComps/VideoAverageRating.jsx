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

function VideoAverageRating({ selectedVideo }) {
  if (!selectedVideo) return <></>;

  const viewCount = Number.isFinite(selectedVideo?.views_count)
    ? selectedVideo.views_count
    : 0;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 text-slate-600 dark:text-slate-300 sm:flex-nowrap lg:justify-end">
      <div className="inline-flex items-center gap-2">
        <span className="text-xl font-semibold leading-none text-slate-900 dark:text-white">
          {selectedVideo?.average_rating > 0
            ? (Math.floor(selectedVideo.average_rating * 10) / 10).toFixed(1)
            : "0.0"}
        </span>

        <div>
          <div className="flex items-center gap-0.5">
            {[...Array(5)].map((_, i) => {
              const starValue = Math.round(selectedVideo?.average_rating || 0);
              return (
                <svg
                  key={i}
                  className={`h-3.5 w-3.5 ${
                    i < starValue
                      ? "fill-yellow-400 text-yellow-400"
                      : "fill-slate-200 text-slate-200 dark:fill-slate-800 dark:text-slate-800"
                  } transition-all duration-300`}
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                >
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
              );
            })}
          </div>
          <span className="text-[9px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500">
            Reyting
          </span>
        </div>
      </div>

      <div className="hidden h-8 w-px bg-slate-200 dark:bg-slate-800 sm:block" />

      <div className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <svg
          className="h-4 w-4 text-sky-500 dark:text-sky-300"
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
        <div className="whitespace-nowrap text-sm font-semibold text-slate-700 dark:text-slate-200">
          Ko'rishlar: {formatViewCount(viewCount)}
        </div>
      </div>
    </div>
  );
}

export default VideoAverageRating;


