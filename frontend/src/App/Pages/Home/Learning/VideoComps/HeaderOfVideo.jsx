import { useNavigate } from "react-router-dom";

function HeaderOfVideo({ selectedVideo, certificateAction = null, compact = false }) {
  const navigate = useNavigate();

  if (compact) {
    return (
      <div className="border-b border-[#e5e7eb] bg-white/95 px-3 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 sm:px-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white text-slate-700 transition-colors hover:bg-[#fafbfd] active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Orqaga qaytish"
            >
              <svg
                className="h-4 w-4"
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

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="block h-3 w-0.5 rounded-full bg-cyan-400" />
                <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                  Video dars
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                {selectedVideo?.title || "Video tanlanmagan"}
              </h1>
            </div>
          </div>

          {certificateAction ? (
            <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
              <button
                type="button"
                onClick={certificateAction.onClick}
                disabled={certificateAction.disabled}
                className={`inline-flex h-9 items-center justify-center rounded-lg px-3 text-xs font-semibold transition-all duration-300 active:scale-[0.98] ${
                  certificateAction.disabled
                    ? "cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                    : certificateAction.tone === "emerald"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                      : certificateAction.tone === "amber"
                        ? "bg-amber-500 text-white hover:bg-amber-400"
                        : "bg-slate-900 text-white hover:bg-sky-500 dark:bg-white dark:text-slate-950 dark:hover:bg-sky-400 dark:hover:text-white"
                }`}
              >
                {certificateAction.label}
              </button>

              {certificateAction.helper ? (
                <p className="max-w-xs text-[11px] font-medium leading-4 text-slate-500 dark:text-slate-400 sm:text-right">
                  {certificateAction.helper}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
      <div className="flex flex-col gap-4 border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#e5e7eb] bg-white text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] active:scale-[0.98] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
            aria-label="Orqaga qaytish"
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

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="block h-4 w-1 rounded-full bg-cyan-400" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                Video dars
              </span>
            </div>
            <h1 className="mt-1 truncate text-[1.65rem] font-semibold tracking-tight text-slate-900 dark:text-white md:text-[1.95rem]">
              {selectedVideo?.title || "Video tanlanmagan"}
            </h1>
          </div>
        </div>

        {certificateAction ? (
          <div className="flex flex-col items-stretch gap-2 md:items-end">
            <button
              type="button"
              onClick={certificateAction.onClick}
              disabled={certificateAction.disabled}
              className={`inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition-all duration-300 active:scale-[0.98] ${
                certificateAction.disabled
                  ? "cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                  : certificateAction.tone === "emerald"
                    ? "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                    : certificateAction.tone === "amber"
                      ? "bg-amber-500 text-white hover:bg-amber-400"
                      : "bg-slate-900 text-white hover:bg-sky-500 dark:bg-white dark:text-slate-950 dark:hover:bg-sky-400 dark:hover:text-white"
              }`}
            >
              {certificateAction.label}
            </button>

            {certificateAction.helper ? (
              <p className="max-w-xs text-xs font-medium leading-5 text-slate-500 dark:text-slate-400 md:text-right">
                {certificateAction.helper}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default HeaderOfVideo;
