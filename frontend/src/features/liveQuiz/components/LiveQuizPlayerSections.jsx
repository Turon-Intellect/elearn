import {
  CheckCircleIcon,
  ClockIcon,
  PlayCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { LiveQuizPanel } from "./LiveQuizCards.jsx";
import {
  LiveQuizAnswerGrid,
  LiveQuizCodeDisplay,
  LiveQuizLeaderboard,
  LiveQuizPodium,
  LiveQuizTimerRing,
} from "./LiveQuizSessionView.jsx";
import {
  cn,
  formatNumber,
  formatRankLabel,
  resolveLiveQuizMediaUrl,
} from "../utils/liveQuizFormatters.js";
import {
  getLiveQuizStatusSurfaceClass,
  liveQuizButtonPrimaryClass,
  liveQuizHeadingClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export function LiveQuizLobbySection({ code, currentScore, joinedCount, teacherName }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <LiveQuizPanel
        badge="Kutish xonasi"
        title="Sessiya hali boshlanmadi"
        subtitle="O'qituvchi boshlaguncha shu ekranda kuting."
      >
        <div className="grid gap-4 md:grid-cols-3">
          <StatPanel label="O'qituvchi" value={teacherName} />
          <StatPanel label="Ishtirokchilar" value={formatNumber(joinedCount)} />
          <StatPanel label="Sizning balingiz" value={formatNumber(currentScore)} />
        </div>
      </LiveQuizPanel>

      <LiveQuizCodeDisplay code={code} />
    </div>
  );
}

export function LiveQuizQuestionSection({
  answerMutation,
  countdown,
  currentQuestion,
  currentQuestionNumber,
  displayScore,
  feedback,
  feedbackTone,
  gainedScore,
  onSelectChoice,
  selectedChoiceId,
  submittedChoiceId,
  totalQuestions,
}) {
  const FeedbackIcon = feedbackTone.icon;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)]">
      <div className="space-y-6">
        <LiveQuizPanel
          badge={`Savol ${currentQuestionNumber}/${totalQuestions}`}
          title={currentQuestion.text}
          subtitle="Katta rangli javob kartalari ochiq qoladi. Javob yuborilgach kartalar faolsiz bo'ladi."
        >
          {currentQuestion.imageUrl ? (
            <img
              src={resolveLiveQuizMediaUrl(currentQuestion.imageUrl)}
              alt={currentQuestion.text}
              className="mb-5 h-64 w-full rounded-[1.8rem] object-cover"
            />
          ) : null}

          <LiveQuizAnswerGrid
            choices={currentQuestion.choices}
            disabled={answerMutation.isPending || Boolean(submittedChoiceId)}
            selectedChoiceId={selectedChoiceId}
            lockedChoiceId={submittedChoiceId}
            onSelect={onSelectChoice}
          />
        </LiveQuizPanel>
      </div>

      <div className="space-y-6">
        <LiveQuizPanel
          badge="Taymer"
          title="Qolgan vaqt"
          subtitle="Faol savol uchun jonli hisoblagich."
        >
          <div className="flex items-center justify-center">
            <LiveQuizTimerRing
              remainingSeconds={countdown.remainingSeconds}
              totalSeconds={countdown.totalSeconds}
              label="Savol taymeri"
            />
          </div>
        </LiveQuizPanel>

        <LiveQuizPanel
          badge="Sizning statistikangiz"
          title={feedbackTone.title}
          subtitle={feedback?.message || "Javob yuboring yoki taymer tugashini kuting."}
        >
          <div className="space-y-4">
            <div className={cn(getLiveQuizStatusSurfaceClass(feedbackTone.tone), "rounded-[1.5rem] p-4")}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-extrabold">Javob holati</p>
                <FeedbackIcon className="h-5 w-5" />
              </div>
              <p className={cn("mt-3 text-lg font-extrabold", liveQuizHeadingClass)}>
                {submittedChoiceId
                  ? "Javob qabul qilindi, keyingi bosqich kutilmoqda."
                  : "Hali javob yuborilmadi."}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <StatPanel label="Olingan ball" value={formatNumber(gainedScore)} />
              <StatPanel label="Joriy ball" value={formatNumber(displayScore)} />
            </div>
          </div>
        </LiveQuizPanel>
      </div>
    </div>
  );
}

export function LiveQuizLeaderboardSection({
  currentUserId,
  displayScore,
  feedbackRank,
  feedbackTone,
  leaderboard,
}) {
  const FeedbackIcon = feedbackTone.icon;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <LiveQuizPanel
        badge="Reyting"
        title="Savol yakuni"
        subtitle="Tizim hisoblagan ball va reytinglar."
      >
        <LiveQuizLeaderboard leaderboard={leaderboard} currentUserId={currentUserId} />
      </LiveQuizPanel>

      <LiveQuizPanel
        badge="Sizning natijangiz"
        title={formatRankLabel(feedbackRank)}
        subtitle="Savoldan keyingi natijangiz."
      >
        <div className="grid gap-3">
          <div className={cn(getLiveQuizStatusSurfaceClass(feedbackTone.tone), "rounded-[1.5rem] p-4")}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-extrabold">Natija</p>
              <FeedbackIcon className="h-5 w-5" />
            </div>
            <p className={cn("mt-3 text-2xl font-extrabold", liveQuizHeadingClass)}>{feedbackTone.title}</p>
          </div>
          <StatPanel label="Joriy ball" value={formatNumber(displayScore)} />
          <StatPanel label="O'rin" value={formatRankLabel(feedbackRank)} />
        </div>
      </LiveQuizPanel>
    </div>
  );
}

export function LiveQuizFinishedSection({
  currentRank,
  currentUserId,
  leaderboard,
  onJoinAnother,
  score,
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <LiveQuizPanel
        badge="Yakuniy podium"
        title="O'yin yakunlandi"
        subtitle="Eng yaxshi 3 talik podiumi va yakuniy o'rin."
      >
        <LiveQuizPodium leaderboard={leaderboard} currentUserId={currentUserId} />
      </LiveQuizPanel>

      <LiveQuizPanel
        badge="Yakuniy natija"
        title={formatRankLabel(currentRank)}
        subtitle="Tizim hisoblagan yakuniy natija."
      >
        <div className="grid gap-3">
          <StatPanel label="Yakuniy ball" value={formatNumber(score)} />
          <StatPanel label="O'rin" value={formatRankLabel(currentRank)} />
          <button
            type="button"
            onClick={onJoinAnother}
            className={cn(liveQuizButtonPrimaryClass, "rounded-[1.35rem]")}
          >
            <PlayCircleIcon className="h-4 w-4" />
            Boshqa o'yinga qo'shilish
          </button>
        </div>
      </LiveQuizPanel>
    </div>
  );
}

export function buildFeedbackTone(feedback) {
  if (feedback?.isCorrect === true) {
    return { tone: "emerald", icon: CheckCircleIcon, title: "To'g'ri javob" };
  }

  if (feedback?.isCorrect === false) {
    return { tone: "rose", icon: XCircleIcon, title: "Noto'g'ri javob" };
  }

  return { tone: "cyan", icon: ClockIcon, title: "Javob yuborildi" };
}

function StatPanel({ label, value }) {
  return (
    <div className={cn(liveQuizSoftCardClass, "rounded-[1.35rem] p-4")}>
      <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>{label}</p>
      <p className={cn("mt-3 text-2xl font-extrabold", liveQuizHeadingClass)}>{value}</p>
    </div>
  );
}
