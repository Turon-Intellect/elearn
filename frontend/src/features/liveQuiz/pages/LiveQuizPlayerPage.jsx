import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  LiveQuizConnectionBadge,
  LiveQuizPhaseBadge,
} from "../components/LiveQuizSessionView.jsx";
import {
  LiveQuizFinishedSection,
  LiveQuizLeaderboardSection,
  LiveQuizLobbySection,
  LiveQuizQuestionSection,
  buildFeedbackTone,
} from "../components/LiveQuizPlayerSections.jsx";
import {
  LiveQuizAuthGuard,
  LiveQuizEmptyState,
  LiveQuizErrorState,
  LiveQuizLoadingScreen,
} from "../components/LiveQuizStates.jsx";
import { useLiveQuizCountdown } from "../hooks/useLiveQuizCountdown.js";
import { useLiveQuizSession } from "../hooks/useLiveQuizSession.js";
import useExamSecurity from "../../../Hooks/useExamSecurity.js";
import ExamSecurityGate from "../../../App/Companents/Security/ExamSecurityGate.jsx";
import useTestFaceEntry from "../../../Hooks/useTestFaceEntry.jsx";
import { getStoredJoinProfile } from "../utils/liveQuizStorage.js";
import { hasLiveQuizEntry, consumeLiveQuizEntry } from "../utils/liveQuizEntry.js";
import liveQuizApi from "../services/liveQuizApi.js";
import { cn } from "../utils/liveQuizFormatters.js";
import { normalizeLiveQuizAnswerFeedback } from "../utils/liveQuizNormalizers.js";
import {
  liveQuizButtonSecondaryClass,
  liveQuizHeadingClass,
  liveQuizMutedClass,
  liveQuizShellClass,
  liveQuizThemeClass,
} from "../utils/liveQuizStyles.js";

function PlayerContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const { code } = useParams();
  const initialSession = location.state?.session ?? null;
  const [entered, setEntered] = useState(() => Boolean(initialSession) && hasLiveQuizEntry(code));
  const [entering, setEntering] = useState(false);
  const faceEntry = useTestFaceEntry();
  useEffect(() => { consumeLiveQuizEntry(code); }, [code]);

  const sessionState = useLiveQuizSession({
    code,
    enabled: Boolean(code) && entered,
    initialSession: entered ? initialSession : null,
  });

  const [selectedChoiceId, setSelectedChoiceId] = useState(null);
  const [submittedChoiceId, setSubmittedChoiceId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [questionBaseScore, setQuestionBaseScore] = useState(0);
  const questionIdRef = useRef(null);

  const currentQuestion = sessionState.session?.currentQuestion ?? null;
  const security = useExamSecurity({ active: sessionState.session?.status === "question", resource: { type: "live_quiz", code } });
  const currentUserId = sessionState.session?.me?.userId ?? null;
  const currentScore = sessionState.session?.me?.score ?? 0;
  const currentRank =
    sessionState.session?.leaderboard?.findIndex(
      (participant) => participant.userId === currentUserId,
    ) + 1 || 0;

  useEffect(() => {
    const nextQuestionId = currentQuestion?.id ?? null;

    if (!nextQuestionId || nextQuestionId === questionIdRef.current) return;

    questionIdRef.current = nextQuestionId;
    setQuestionBaseScore(currentScore);
    setSelectedChoiceId(null);
    setSubmittedChoiceId(null);
    setFeedback(null);
  }, [currentQuestion?.id, currentScore]);

  useEffect(() => {
    if (!submittedChoiceId || !sessionState.session?.me) return;
    if (
      sessionState.session.status !== "leaderboard" &&
      sessionState.session.status !== "finished"
    ) {
      return;
    }

    const nextScore = sessionState.session.me.score ?? 0;
    const scoreDelta = Math.max(nextScore - questionBaseScore, 0);
    const nextRank =
      sessionState.session.leaderboard.findIndex(
        (participant) => participant.userId === sessionState.session.me.userId,
      ) + 1 || 0;

    setFeedback((previousValue) => ({
      isCorrect: previousValue?.isCorrect ?? null,
      gainedScore: previousValue?.gainedScore ?? scoreDelta,
      currentScore: previousValue?.currentScore ?? nextScore,
      leaderboardPosition: previousValue?.leaderboardPosition ?? nextRank,
      message: previousValue?.message || "Javob qabul qilindi.",
      raw: previousValue?.raw ?? null,
    }));
  }, [
    questionBaseScore,
    sessionState.session?.leaderboard,
    sessionState.session?.me,
    sessionState.session?.status,
    submittedChoiceId,
  ]);

  const answerMutation = useMutation({
    mutationFn: (choice) =>
      liveQuizApi.submitAnswer({
        code,
        choice_id: choice.id,
      }),
    onSuccess: (response, choice) => {
      setSelectedChoiceId(choice.id);
      setSubmittedChoiceId(choice.id);
      setFeedback(normalizeLiveQuizAnswerFeedback(response.data));
      toast.success("Javob yuborildi.");
    },
    onError: (error) => {
      toast.error(error.message || "Javob yuborilmadi.");
    },
  });

  const countdown = useLiveQuizCountdown({
    resetKey: `${sessionState.session?.status}-${currentQuestion?.id ?? "none"}`,
    durationSeconds: currentQuestion?.timeLimitSeconds,
    startedAt: sessionState.session?.questionStartedAt,
    endsAt: sessionState.session?.questionEndsAt,
    active: sessionState.session?.status === "question",
  });

  const enter = async () => {
    setEntering(true);
    try {
      await faceEntry.run(() => liveQuizApi.joinLiveQuiz({
        code, display_name: getStoredJoinProfile()?.displayName || "",
      }));
      setEntered(true);
    } catch (failure) {
      if (failure.code !== "FACE_ID_CANCELLED") toast.error(failure.message || "Testga kirilmadi.");
    } finally { setEntering(false); }
  };

  if (!entered && code) return <div className="mx-auto max-w-lg space-y-4 rounded-2xl border bg-white p-6 text-slate-900 dark:bg-slate-900 dark:text-white">
    {faceEntry.dialog}
    <h1 className="text-xl font-bold">Jonli testga kirish</h1>
    <p>Testni davom ettirishdan oldin FaceID orqali yuzingizni tasdiqlang.</p>
    <button disabled={entering} onClick={() => void enter()} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{entering ? "Tekshirilmoqda…" : "FaceID orqali davom ettirish"}</button>
  </div>;

  if (!code) {
    return (
      <LiveQuizErrorState
        title="Kod topilmadi"
        description="Ishtirokchi sahifasi uchun sessiya kodi kerak."
        onAction={() => navigate("/live-quiz/join")}
      />
    );
  }

  if (!sessionState.session && !sessionState.error) {
    return (
      <LiveQuizLoadingScreen
        title="Ishtirokchi ulanmoqda"
        description="Sessiya WebSocket va polling orqali olinmoqda."
      />
    );
  }

  if (sessionState.error && !sessionState.session) {
    return (
      <LiveQuizErrorState
        title="Ishtirokchi sessiyasi topilmadi"
        description={sessionState.error.message || "Sessiya holati olinmadi."}
        onAction={() => void sessionState.refreshSession()}
      />
    );
  }

  const session = sessionState.session;
  if (session?.status === "question" && !security.ready) return <ExamSecurityGate security={security} />;
  const displayScore = feedback?.currentScore ?? session?.me?.score ?? 0;
  const gainedScore =
    feedback?.gainedScore ??
    Math.max((session?.me?.score ?? 0) - questionBaseScore, 0);
  const feedbackRank = feedback?.leaderboardPosition ?? currentRank;
  const feedbackTone = buildFeedbackTone(feedback);

  return (
    <div className={liveQuizThemeClass}>
      <div className="relative z-10 min-h-[calc(100vh-4rem)] py-4">
        <div className="app-shell app-shell-gutter space-y-6">
          <header className={cn(liveQuizShellClass, "flex flex-wrap items-center justify-between gap-4 rounded-[1.9rem] px-5 py-4")}>
            <button
              type="button"
              onClick={() => navigate("/live-quiz/join")}
              className={cn(liveQuizButtonSecondaryClass, "px-4 py-2.5")}
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Qo'shilish sahifasi
            </button>

            <div className="text-center">
              <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                {session?.quiz?.subjectName}
              </p>
              <h1 className={cn("mt-2 text-2xl font-extrabold", liveQuizHeadingClass)}>
                {session?.quiz?.title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <LiveQuizPhaseBadge status={session?.status} />
              <LiveQuizConnectionBadge
                connectionStatus={sessionState.connectionStatus}
                transport={sessionState.transport}
              />
            </div>
          </header>

          {session?.status === "lobby" ? (
            <LiveQuizLobbySection
              code={code}
              currentScore={session?.me?.score}
              joinedCount={session?.joinedCount}
              teacherName={session?.quiz?.teacherName}
            />
          ) : session?.status === "question" && currentQuestion ? (
            <LiveQuizQuestionSection
              answerMutation={answerMutation}
              countdown={countdown}
              currentQuestion={currentQuestion}
              currentQuestionNumber={session.currentQuestionNumber}
              displayScore={displayScore}
              feedback={feedback}
              feedbackTone={feedbackTone}
              gainedScore={gainedScore}
              onSelectChoice={(choice) => {
                if (submittedChoiceId || answerMutation.isPending) return;
                setSelectedChoiceId(choice.id);
                answerMutation.mutate(choice);
              }}
              selectedChoiceId={selectedChoiceId}
              submittedChoiceId={submittedChoiceId}
              totalQuestions={session.totalQuestions}
            />
          ) : session?.status === "leaderboard" ? (
            <LiveQuizLeaderboardSection
              currentUserId={currentUserId}
              displayScore={displayScore}
              feedbackRank={feedbackRank}
              feedbackTone={feedbackTone}
              leaderboard={session.leaderboard}
            />
          ) : session?.status === "finished" ? (
            <LiveQuizFinishedSection
              currentRank={currentRank}
              currentUserId={currentUserId}
              leaderboard={session.leaderboard}
              onJoinAnother={() => navigate("/live-quiz/join")}
              score={session?.me?.score}
            />
          ) : (
            <LiveQuizEmptyState
              title="Sessiya holati kutilmoqda"
              description="Joriy holat bo'yicha ishtirokchi ko'rinishi hali tayyor emas. Sessiya yangilangach ekran yangilanadi."
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function LiveQuizPlayerPage() {
  return (
    <LiveQuizAuthGuard>
      <PlayerContent />
    </LiveQuizAuthGuard>
  );
}
