import { cn } from "./liveQuizFormatters.js";

const cardBaseClass =
  "relative overflow-hidden border transition-all duration-200";

const pillBaseClass =
  "inline-flex items-center justify-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold shadow-sm";

const buttonBaseClass =
  "inline-flex min-h-[3rem] items-center justify-center gap-2 rounded-lg border px-5 py-3 text-[12px] font-semibold transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0";

export const liveQuizThemeClass =
  "relative min-h-[calc(100vh-4rem)] overflow-x-hidden bg-transparent text-slate-900 dark:bg-transparent dark:text-slate-100";

export const liveQuizShellClass = cn(
  cardBaseClass,
  "rounded-2xl border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]",
);

export const liveQuizSoftCardClass = cn(
  cardBaseClass,
  "rounded-2xl border-[#eef2f7] bg-[#fbfcfe] shadow-sm dark:border-slate-800 dark:bg-slate-900/78 dark:shadow-none",
);

export const liveQuizMiniCardClass = cn(
  cardBaseClass,
  "rounded-xl border-[#eef2f7] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/82 dark:shadow-none",
);

export const liveQuizAccentCardClass = cn(
  cardBaseClass,
  "rounded-2xl border-[#dbeafe] bg-[#f5f9ff] shadow-sm dark:border-sky-500/25 dark:bg-[#163f8f]/12 dark:shadow-none",
);

export const liveQuizEmeraldCardClass = cn(
  cardBaseClass,
  "rounded-2xl border-emerald-200 bg-emerald-50 shadow-sm dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:shadow-none",
);

export const liveQuizDangerCardClass = cn(
  cardBaseClass,
  "rounded-2xl border-rose-200 bg-rose-50 shadow-sm dark:border-rose-500/25 dark:bg-rose-500/10 dark:shadow-none",
);

export const liveQuizChipClass = cn(
  pillBaseClass,
  "border-[#dbe3ee] bg-white text-[#163f8f] dark:border-slate-700 dark:bg-slate-900/90 dark:text-sky-300",
);

const liveQuizStatusToneMap = {
  cyan:
    "border-[#cfe0ff] bg-[#eef4ff] text-[#163f8f] dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  amber:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  emerald:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
  rose:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  violet:
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300",
  neutral:
    "border-[#dbe3ee] bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300",
};

export const getLiveQuizStatusClass = (tone = "neutral") =>
  cn(pillBaseClass, liveQuizStatusToneMap[tone] || liveQuizStatusToneMap.neutral);

export const liveQuizButtonPrimaryClass = cn(
  buttonBaseClass,
  "border-[#163f8f] bg-[#163f8f] text-white shadow-sm hover:bg-[#1d4fa3] hover:shadow-md dark:border-[#2455aa] dark:bg-[#2455aa] dark:hover:bg-[#2d63c6]",
);

export const liveQuizButtonSecondaryClass = cn(
  buttonBaseClass,
  "border-[#dbe3ee] bg-white text-slate-700 shadow-sm hover:bg-[#f7faff] hover:text-[#163f8f] dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 dark:hover:bg-slate-800",
);

export const liveQuizButtonSoftClass = cn(
  buttonBaseClass,
  "border-[#cfe0ff] bg-[#eef4ff] text-[#163f8f] shadow-sm hover:bg-[#e4efff] dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/15",
);

export const liveQuizButtonDangerClass = cn(
  buttonBaseClass,
  "border-rose-200 bg-rose-50 text-rose-700 shadow-sm hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/15",
);

export const liveQuizInputClass =
  "w-full border border-[#dbe3ee] bg-white text-[#1f2937] shadow-sm outline-none transition focus:border-[#163f8f] focus:ring-4 focus:ring-[#163f8f]/10 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/10";

export const liveQuizHeadingClass = "text-[#1f2937] dark:text-white";
export const liveQuizBodyClass = "text-slate-600 dark:text-slate-300";
export const liveQuizMutedClass = "text-[#8b95a7] dark:text-slate-400";
export const liveQuizAccentTextClass = "text-[#163f8f] dark:text-sky-300";
export const liveQuizSuccessTextClass = "text-emerald-700 dark:text-emerald-300";
export const liveQuizWarningTextClass = "text-amber-700 dark:text-amber-300";
export const liveQuizNeutralSurfaceClass =
  "border-[#dbe3ee] bg-white dark:border-slate-700 dark:bg-slate-900/90";

const liveQuizStatusSurfaceToneMap = {
  cyan:
    "border-[#cfe0ff] bg-[#eef4ff] text-[#163f8f] dark:border-sky-500/30 dark:bg-sky-500/12 dark:text-sky-300",
  amber:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-300",
  emerald:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/12 dark:text-emerald-300",
  rose:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-300",
  violet:
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/12 dark:text-violet-300",
  neutral:
    "border-[#dbe3ee] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900/88 dark:text-slate-200",
};

export const liveQuizMetricToneMap = {
  cyan: {
    shell: cn(
      liveQuizMiniCardClass,
      "rounded-2xl border-[#dbeafe] bg-[#f5f9ff] dark:border-sky-500/25 dark:bg-slate-900/82",
    ),
    icon: cn(
      getLiveQuizStatusClass("cyan"),
      "h-11 w-11 rounded-lg px-0 py-0 text-[#163f8f] shadow-none dark:text-sky-300",
    ),
    label: "text-[#163f8f] dark:text-sky-300",
  },
  amber: {
    shell: cn(
      liveQuizMiniCardClass,
      "rounded-2xl border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-slate-900/82",
    ),
    icon: cn(
      getLiveQuizStatusClass("amber"),
      "h-11 w-11 rounded-lg px-0 py-0 text-amber-700 shadow-none dark:text-amber-300",
    ),
    label: "text-amber-700 dark:text-amber-300",
  },
  emerald: {
    shell: cn(
      liveQuizMiniCardClass,
      "rounded-2xl border-emerald-200 bg-emerald-50 dark:border-emerald-500/25 dark:bg-slate-900/82",
    ),
    icon: cn(
      getLiveQuizStatusClass("emerald"),
      "h-11 w-11 rounded-lg px-0 py-0 text-emerald-700 shadow-none dark:text-emerald-300",
    ),
    label: "text-emerald-700 dark:text-emerald-300",
  },
  violet: {
    shell: cn(
      liveQuizMiniCardClass,
      "rounded-2xl border-violet-200 bg-violet-50 dark:border-violet-500/25 dark:bg-slate-900/82",
    ),
    icon: cn(
      getLiveQuizStatusClass("violet"),
      "h-11 w-11 rounded-lg px-0 py-0 text-violet-700 shadow-none dark:text-violet-300",
    ),
    label: "text-violet-700 dark:text-violet-300",
  },
};

export const liveQuizMetricHelperClass = "text-slate-600 dark:text-slate-300";

export const getLiveQuizStatusSurfaceClass = (tone = "neutral") =>
  cn(
    "border shadow-sm dark:shadow-none",
    liveQuizStatusSurfaceToneMap[tone] || liveQuizStatusSurfaceToneMap.neutral,
  );

export const liveQuizAnswerTileStyles = [
  "border-white/30 bg-[linear-gradient(135deg,#ef4444_0%,#dc2626_100%)] text-white",
  "border-white/30 bg-[linear-gradient(135deg,#3b82f6_0%,#2563eb_100%)] text-white",
  "border-white/30 bg-[linear-gradient(135deg,#fcd34d_0%,#f59e0b_100%)] text-slate-900",
  "border-white/30 bg-[linear-gradient(135deg,#22c55e_0%,#16a34a_100%)] text-white",
];

export const liveQuizCodeTextStyle = { textIndent: "0.45em" };
export const liveQuizCodeInputStyle = { textIndent: "0.42em" };


