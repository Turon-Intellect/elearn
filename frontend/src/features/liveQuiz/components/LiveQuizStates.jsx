import {
  ArrowPathIcon,
  ArrowRightOnRectangleIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { useNavigate } from "react-router-dom";
import { hasLiveQuizAuth } from "../utils/liveQuizAuth.js";
import { cn } from "../utils/liveQuizFormatters.js";
import {
  liveQuizBodyClass,
  liveQuizButtonDangerClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSoftClass,
  liveQuizDangerCardClass,
  liveQuizHeadingClass,
  liveQuizShellClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export function LiveQuizLoadingScreen({
  title = "Yuklanmoqda",
  description = "Jonli test ma'lumotlari tayyorlanmoqda.",
  compact = false,
}) {
  return (
    <div
      className={cn(
        liveQuizShellClass,
        "flex flex-col items-center justify-center rounded-[2rem] p-8 text-center",
        compact ? "min-h-[240px]" : "min-h-[420px]",
      )}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-full border border-sky-200 bg-sky-500/10 text-sky-700">
        <ArrowPathIcon className="h-7 w-7 animate-spin" />
      </div>
      <h2 className={cn("mt-6 text-2xl font-extrabold", liveQuizHeadingClass)}>{title}</h2>
      <p className={cn("mt-3 max-w-md text-sm leading-6", liveQuizBodyClass)}>{description}</p>
    </div>
  );
}

export function LiveQuizErrorState({
  title = "Xatolik yuz berdi",
  description = "Ma'lumotlarni olishda muammo bo'ldi.",
  actionLabel = "Qayta urinish",
  onAction,
}) {
  return (
    <div className={cn(liveQuizDangerCardClass, "rounded-[2rem] p-8")}>
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-500/10 text-rose-600">
            <ExclamationTriangleIcon className="h-7 w-7" />
          </div>
          <div>
            <h2 className={cn("text-2xl font-extrabold", liveQuizHeadingClass)}>{title}</h2>
            <p className={cn("mt-2 max-w-2xl text-sm leading-6", liveQuizBodyClass)}>{description}</p>
          </div>
        </div>

        {onAction ? (
          <button
            type="button"
            onClick={onAction}
            className={liveQuizButtonDangerClass}
          >
            <ArrowPathIcon className="h-4 w-4" />
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function LiveQuizEmptyState({
  title = "Ma'lumot topilmadi",
  description = "Hozircha ko'rsatish uchun ma'lumot yo'q.",
  actionLabel,
  onAction,
}) {
  return (
    <div className={cn(liveQuizSoftCardClass, "rounded-[2rem] p-8 text-center")}>
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-200 bg-amber-500/10 text-amber-600">
        <SparklesIcon className="h-7 w-7" />
      </div>
      <h2 className={cn("mt-5 text-2xl font-extrabold", liveQuizHeadingClass)}>{title}</h2>
      <p className={cn("mx-auto mt-3 max-w-xl text-sm leading-6", liveQuizBodyClass)}>{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className={cn(liveQuizButtonSoftClass, "mt-6")}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function LiveQuizAuthGuard({ children }) {
  const navigate = useNavigate();

  if (hasLiveQuizAuth()) {
    return children;
  }

  return (
    <div className="flex min-h-[calc(100vh-180px)] items-center justify-center">
      <div className={cn(liveQuizShellClass, "max-w-xl rounded-[2rem] p-8 text-center")}>
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-sky-700 shadow-[0_14px_28px_rgba(148,163,184,0.14)] dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-sky-300">
          <LockClosedIcon className="h-8 w-8" />
        </div>
        <h2 className={cn("mt-6 text-3xl font-extrabold", liveQuizHeadingClass)}>Jonli test uchun login kerak</h2>
        <p className={cn("mt-3 text-sm leading-6", liveQuizBodyClass)}>
          API va websocket auth mavjud JWT token bilan ishlaydi. Avval tizimga kiring,
          keyin jonli test sahifalaridan foydalaning.
        </p>
        <button
          type="button"
          onClick={() => navigate("/login")}
          className={cn(liveQuizButtonPrimaryClass, "mt-7")}
        >
          <ArrowRightOnRectangleIcon className="h-4 w-4" />
          Kirish
        </button>
      </div>
    </div>
  );
}

