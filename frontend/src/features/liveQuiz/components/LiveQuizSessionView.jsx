import {
  ArrowPathIcon,
  BoltIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  SignalIcon,
  TrophyIcon,
  UserGroupIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { toast } from "sonner";
import {
  cn,
  formatNumber,
  formatRankLabel,
  formatTimeLabel,
  getLiveQuizStatusMeta,
} from "../utils/liveQuizFormatters.js";
import {
  getLiveQuizStatusClass,
  getLiveQuizStatusSurfaceClass,
  liveQuizAccentCardClass,
  liveQuizAccentTextClass,
  liveQuizAnswerTileStyles,
  liveQuizBodyClass,
  liveQuizButtonSecondaryClass,
  liveQuizCodeTextStyle,
  liveQuizHeadingClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export function LiveQuizConnectionBadge({ connectionStatus, transport }) {
  const meta =
    connectionStatus === "connected"
      ? {
          label: "WebSocket ulandi",
          tone: "emerald",
        }
      : connectionStatus === "reconnecting"
        ? {
            label: "Qayta ulanmoqda...",
            tone: "amber",
          }
        : {
            label: transport === "polling" ? "Polling zaxira rejimi" : "Ulanmoqda",
            tone: "neutral",
          };

  return (
    <div
      className={cn(
        getLiveQuizStatusClass(meta.tone),
        "px-3 py-2",
      )}
    >
      {connectionStatus === "reconnecting" ? (
        <ArrowPathIcon className="h-4 w-4 animate-spin" />
      ) : (
        <SignalIcon className="h-4 w-4" />
      )}
      {meta.label}
    </div>
  );
}

export function LiveQuizCodeDisplay({ code }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(code ?? ""));
      toast.success("Kod nusxalandi.");
    } catch {
      toast.error("Kod nusxalanmadi.");
    }
  };

  return (
    <div className={cn(liveQuizAccentCardClass, "rounded-[1.75rem] p-5")}>
      <p className={cn("text-[10px] font-extrabold", liveQuizAccentTextClass)}>
        Sessiya kodi
      </p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          style={liveQuizCodeTextStyle}
          className="rounded-[1.5rem] border border-sky-200 bg-white/84 px-5 py-4 text-center text-3xl font-extrabold text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.82),0_14px_32px_rgba(96,165,250,0.12)] dark:border-sky-500/30 dark:bg-slate-900/90 dark:text-slate-100 sm:text-4xl"
        >
          {code || "------"}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className={cn(liveQuizButtonSecondaryClass, "px-4 py-3")}
        >
          <ClipboardDocumentIcon className="h-4 w-4" />
          Nusxalash
        </button>
      </div>
    </div>
  );
}

export function LiveQuizTimerRing({ remainingSeconds, totalSeconds, label = "Taymer" }) {
  const safeTotal = Math.max(totalSeconds || 0, 1);
  const safeRemaining = Math.max(remainingSeconds || 0, 0);
  const circumference = 2 * Math.PI * 44;
  const offset = circumference - (safeRemaining / safeTotal) * circumference;

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="relative h-28 w-28">
        <svg className="h-28 w-28 -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r="44"
            stroke="rgba(148,163,184,0.2)"
            strokeWidth="12"
            fill="transparent"
          />
          <circle
            cx="60"
            cy="60"
            r="44"
            stroke="url(#liveQuizTimerGradient)"
            strokeWidth="12"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="liveQuizTimerGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className={cn("text-3xl font-extrabold", liveQuizHeadingClass)}>
            {formatTimeLabel(safeRemaining)}
          </p>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
            qoldi
          </p>
        </div>
      </div>
      <p className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

export function LiveQuizParticipantsList({
  participants,
  emptyText = "Hali ishtirokchi ko'rinmadi.",
}) {
  if (!participants?.length) {
    return (
      <div className={cn(liveQuizSoftCardClass, liveQuizBodyClass, "rounded-[1.5rem] p-5 text-sm")}>
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {participants.map((participant, index) => (
        <div
          key={`${participant.userId ?? participant.displayName}-${index}`}
          className={cn(liveQuizSoftCardClass, "rounded-[1.35rem] p-4")}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-200 bg-sky-500/10 text-sky-700">
                <UserGroupIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className={cn("truncate text-sm font-semibold", liveQuizHeadingClass)}>{participant.displayName}</p>
                <p className={cn("mt-1 text-[11px] font-semibold", liveQuizMutedClass)}>
                  Jonli ishtirokchi
                </p>
              </div>
            </div>
            <div className="rounded-full border border-slate-200 bg-white/88 px-3 py-2 text-xs font-extrabold text-slate-600 shadow-[0_10px_22px_rgba(148,163,184,0.1)] dark:border-slate-700/80 dark:bg-slate-900/88 dark:text-slate-300">
              {formatNumber(participant.score)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function LiveQuizLeaderboard({
  leaderboard,
  currentUserId,
  compact = false,
  title = "Reyting",
}) {
  if (!leaderboard?.length) {
    return (
      <div className={cn(liveQuizSoftCardClass, liveQuizBodyClass, "rounded-[1.5rem] p-5 text-sm")}>
        {title} hali shakllanmadi.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {leaderboard.map((participant) => {
        const isCurrentUser = currentUserId && participant.userId === currentUserId;

        return (
          <div
            key={`${participant.userId ?? participant.displayName}-${participant.rank}`}
            className={cn(
              "rounded-[1.45rem] border p-4 transition duration-200 shadow-[0_14px_30px_rgba(148,163,184,0.1)] dark:shadow-[0_14px_30px_rgba(2,6,23,0.18)]",
              isCurrentUser
                ? "border-sky-200 bg-[linear-gradient(135deg,rgba(239,246,255,0.98),rgba(255,255,255,0.94))] dark:border-sky-500/30 dark:bg-[linear-gradient(135deg,rgba(8,47,73,0.72),rgba(15,23,42,0.92))]"
                : "border-slate-200 bg-white/88 dark:border-slate-700/80 dark:bg-slate-900/88",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-lg font-extrabold",
                  isCurrentUser
                    ? "border-sky-200 bg-sky-500/12 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/12 dark:text-sky-300"
                    : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-200",
                )}>
                  {participant.rank}
                </div>
                <div className="min-w-0">
                  <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                    {formatRankLabel(participant.rank)}
                  </p>
                  <p className={cn("mt-2 truncate font-semibold", liveQuizHeadingClass, compact ? "text-sm" : "text-base")}>
                    {participant.displayName}
                  </p>
                </div>
              </div>
              <div className="rounded-[1.2rem] border border-slate-200 bg-slate-950 px-4 py-3 text-right text-white shadow-[0_16px_28px_rgba(15,23,42,0.14)] dark:border-slate-700/80">
                <p className={cn("font-extrabold", compact ? "text-lg" : "text-2xl")}>
                  {formatNumber(participant.score)}
                </p>
                <p className="text-[10px] font-extrabold text-slate-300">
                  ball
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LiveQuizQuestionSummary({ summary }) {
  if (!summary) {
    return (
      <div className={cn(liveQuizSoftCardClass, liveQuizBodyClass, "rounded-[1.5rem] p-5 text-sm")}>
        Savol bo'yicha xulosa hali kelmadi.
      </div>
    );
  }

  const cards = [
    {
      label: "Qabul qilingan",
      value: formatNumber(summary.answersReceived),
      icon: BoltIcon,
      tone: "cyan",
    },
    {
      label: "To'g'ri",
      value: formatNumber(summary.correctAnswers),
      icon: CheckCircleIcon,
      tone: "emerald",
    },
    {
      label: "Javobsiz",
      value: formatNumber(summary.unanswered),
      icon: "XCircleIcon",
      tone: "amber",
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon === "XCircleIcon" ? XCircleIcon : card.icon;

        return (
          <div
            key={card.label}
            className={cn(getLiveQuizStatusSurfaceClass(card.tone), "rounded-[1.45rem] p-4")}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-extrabold">{card.label}</p>
              <Icon className="h-5 w-5" />
            </div>
            <p className="mt-4 text-3xl font-extrabold">{card.value}</p>
          </div>
        );
      })}
    </div>
  );
}

export function LiveQuizAnswerGrid({
  choices,
  disabled,
  selectedChoiceId,
  lockedChoiceId,
  onSelect,
}) {
  const activeChoiceId = lockedChoiceId ?? selectedChoiceId ?? null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {choices.map((choice, index) => {
        const isActive = activeChoiceId === choice.id;

        return (
          <button
            key={choice.id ?? `${choice.text}-${index}`}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(choice)}
            className={cn(
              "relative isolate flex min-h-32 items-end justify-between overflow-hidden rounded-[1.9rem] border p-5 text-left shadow-[0_18px_40px_rgba(0,0,0,0.16)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_rgba(15,23,42,0.18)]",
              liveQuizAnswerTileStyles[index % liveQuizAnswerTileStyles.length],
              disabled ? "cursor-not-allowed opacity-70 saturate-75" : "cursor-pointer",
              isActive ? "ring-4 ring-white/85 ring-offset-2 ring-offset-sky-100 dark:ring-slate-950 dark:ring-offset-slate-900" : "",
            )}
          >
            <div>
              <p className="text-[10px] font-extrabold opacity-80">
                Variant {index + 1}
              </p>
              <p className="mt-3 text-xl font-extrabold">{choice.text}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-black/18 text-lg font-extrabold backdrop-blur-sm">
              {index + 1}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function LiveQuizPodium({ leaderboard, currentUserId }) {
  const topThree = leaderboard?.slice(0, 3) ?? [];

  if (!topThree.length) {
    return (
      <div className={cn(liveQuizSoftCardClass, liveQuizBodyClass, "rounded-[1.5rem] p-5 text-sm")}>
        Final podium uchun yetarli ishtirokchi yo'q.
      </div>
    );
  }

  const order = [topThree[1], topThree[0], topThree[2]].filter(Boolean);

  return (
    <div className="grid gap-4 md:grid-cols-3 md:items-end">
      {order.map((participant) => {
        const isWinner = participant.rank === 1;
        const isCurrentUser = currentUserId && participant.userId === currentUserId;
        const height =
          participant.rank === 1
            ? "min-h-56"
            : participant.rank === 2
              ? "min-h-48"
              : "min-h-40";

        return (
          <div
            key={`${participant.userId ?? participant.displayName}-${participant.rank}`}
            className={cn(
              "rounded-[1.75rem] border p-5 text-center shadow-[0_18px_36px_rgba(148,163,184,0.12)] dark:shadow-[0_18px_36px_rgba(2,6,23,0.2)]",
              height,
              isWinner
                ? "border-amber-200 bg-[linear-gradient(135deg,rgba(255,251,235,0.98),rgba(255,255,255,0.95))] dark:border-amber-500/30 dark:bg-[linear-gradient(135deg,rgba(69,26,3,0.72),rgba(15,23,42,0.92))]"
                : "border-slate-200 bg-white/90 dark:border-slate-700/80 dark:bg-slate-900/88",
              isCurrentUser ? "ring-2 ring-sky-200 dark:ring-sky-500/40" : "",
            )}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-200 bg-amber-500/10 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-300">
              <TrophyIcon className="h-7 w-7" />
            </div>
            <p className={cn("mt-5 text-[10px] font-extrabold", liveQuizMutedClass)}>
              {formatRankLabel(participant.rank)}
            </p>
            <p className={cn("mt-2 text-xl font-extrabold", liveQuizHeadingClass)}>{participant.displayName}</p>
            <p className={cn("mt-3 text-3xl font-extrabold", liveQuizAccentTextClass)}>
              {formatNumber(participant.score)}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function LiveQuizPhaseBadge({ status }) {
  const meta = getLiveQuizStatusMeta(status);

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-extrabold",
        getLiveQuizStatusClass(meta.tone),
      )}
    >
      {meta.label}
    </div>
  );
}


