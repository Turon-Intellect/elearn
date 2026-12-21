import {
  ArrowPathIcon,
  BoltIcon,
  PlayIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { LiveQuizPanel, LiveQuizStatusBadge } from "../components/LiveQuizCards.jsx";
import {
  LiveQuizCodeDisplay,
  LiveQuizConnectionBadge,
  LiveQuizLeaderboard,
  LiveQuizParticipantsList,
  LiveQuizPhaseBadge,
  LiveQuizQuestionSummary,
  LiveQuizTimerRing,
} from "../components/LiveQuizSessionView.jsx";
import {
  LiveQuizEmptyState,
  LiveQuizErrorState,
  LiveQuizLoadingScreen,
} from "../components/LiveQuizStates.jsx";
import { useLiveQuizCountdown } from "../hooks/useLiveQuizCountdown.js";
import { useLiveQuizSession } from "../hooks/useLiveQuizSession.js";
import liveQuizApi from "../services/liveQuizApi.js";
import {
  normalizeLiveQuizSession,
  normalizeLiveQuizTemplate,
  safeArray,
} from "../utils/liveQuizNormalizers.js";
import { cn, formatNumber, formatTimeLabel } from "../utils/liveQuizFormatters.js";
import { getStoredHostCode, setStoredHostCode } from "../utils/liveQuizStorage.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSecondaryClass,
  liveQuizEmeraldCardClass,
  liveQuizHeadingClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export default function LiveQuizHostPage() {
  const navigate = useNavigate();
  const { quizId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [preparedSession, setPreparedSession] = useState(null);
  const [sessionCode, setSessionCode] = useState(
    () => searchParams.get("code") || getStoredHostCode(quizId) || "",
  );

  const quizQuery = useQuery({
    queryKey: ["liveQuizTemplate", quizId],
    queryFn: async () => normalizeLiveQuizTemplate((await liveQuizApi.getLiveQuiz(quizId)).data),
  });

  const sessionState = useLiveQuizSession({
    code: sessionCode,
    enabled: Boolean(sessionCode),
    initialSession: preparedSession,
  });

  useEffect(() => {
    if (!sessionCode) return;
    setStoredHostCode(quizId, sessionCode);
    setSearchParams({ code: sessionCode }, { replace: true });
  }, [quizId, sessionCode, setSearchParams]);

  const prepareMutation = useMutation({
    mutationFn: () => liveQuizApi.prepareLiveQuiz(quizId),
    onSuccess: (response) => {
      const nextSession = normalizeLiveQuizSession(response.data);
      setPreparedSession(nextSession);
      setSessionCode(nextSession.code);
      toast.success("Lobby kodi yaratildi.");
    },
    onError: (error) => {
      toast.error(error.message || "Sessiya tayyorlanmadi.");
    },
  });

  const startMutation = useMutation({
    mutationFn: () => liveQuizApi.startLiveQuiz(quizId, { code: sessionCode }),
    onSuccess: () => {
      toast.success("Sessiya boshlandi.");
      void sessionState.refreshSession();
    },
    onError: (error) => {
      toast.error(error.message || "Sessiya boshlanmadi.");
    },
  });

  const advanceMutation = useMutation({
    mutationFn: () => liveQuizApi.advanceLiveQuiz(quizId, { code: sessionCode }),
    onSuccess: () => {
      toast.success("Sessiya keyingi bosqichga o'tdi.");
      void sessionState.refreshSession();
    },
    onError: (error) => {
      toast.error(error.message || "Advance bo'lmadi.");
    },
  });

  const quiz = quizQuery.data ?? null;
  const session = sessionState.session;
  const currentQuestion = session?.currentQuestion;
  const participants = session?.participants?.length
    ? session.participants
    : session?.leaderboard ?? [];

  const countdown = useLiveQuizCountdown({
    resetKey: `${session?.status}-${currentQuestion?.id ?? "none"}`,
    durationSeconds: currentQuestion?.timeLimitSeconds,
    startedAt: session?.questionStartedAt,
    endsAt: session?.questionEndsAt,
    active: session?.status === "question",
  });

  if (quizQuery.isLoading) {
    return (
      <LiveQuizLoadingScreen
        title="Host sahifasi tayyorlanmoqda"
        description="Test xulosasi va sessiya boshqaruvi yuklanmoqda."
      />
    );
  }

  if (quizQuery.isError) {
    return (
      <LiveQuizErrorState
        title="Host sahifasi ochilmadi"
        description={quizQuery.error?.message || "Test topilmadi."}
        onAction={() => void quizQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <LiveQuizPanel
        badge="Host / tayyorlash"
        title={quiz.title}
        subtitle={quiz.description || "Jonli testni boshqarish sahifasi"}
        aside={
          <div className="space-y-3 text-right">
            <LiveQuizConnectionBadge
              connectionStatus={sessionState.connectionStatus}
              transport={sessionState.transport}
            />
            <LiveQuizStatusBadge status={quiz.isActive ? "lobby" : "finished"} />
          </div>
        }
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.75fr)]">
          <div className="grid gap-4 md:grid-cols-3">
            <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
              <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Fan
              </p>
              <p className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>{quiz.subjectName}</p>
            </div>
            <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
              <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Savollar
              </p>
              <p className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>
                {formatNumber(quiz.totalQuestions)}
              </p>
            </div>
            <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
              <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Qo'shilganlar
              </p>
              <p className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>
                {formatNumber(session?.joinedCount)}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {sessionCode ? <LiveQuizCodeDisplay code={sessionCode} /> : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => prepareMutation.mutate()}
                disabled={prepareMutation.isPending}
                className={cn(liveQuizButtonSecondaryClass, "rounded-[1.4rem]")}
              >
                {prepareMutation.isPending ? (
                  <ArrowPathIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <BoltIcon className="h-4 w-4" />
                )}
                {sessionCode ? "Yangi kod" : "Kutish xonasini tayyorlash"}
              </button>

              {sessionCode ? (
                <button
                  type="button"
                  onClick={() => navigate(`/live-quiz/play/${sessionCode}`)}
                  className={cn(liveQuizButtonPrimaryClass, "rounded-[1.4rem]")}
                >
                  <UsersIcon className="h-4 w-4" />
                  Ishtirokchi ko'rinishi
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </LiveQuizPanel>

      {!sessionCode ? (
        <LiveQuizEmptyState
        title="Jonli test sessiyasi hali tayyor emas"
          description="Avval 6 xonali kod yaratish uchun `Kutish xonasini tayyorlash` tugmasini bosing."
          actionLabel="Kutish xonasini tayyorlash"
          onAction={() => prepareMutation.mutate()}
        />
      ) : sessionState.error && !session ? (
        <LiveQuizErrorState
          title="Sessiya holati olinmadi"
          description={sessionState.error.message || "Sessiya holati topilmadi."}
          onAction={() => void sessionState.refreshSession()}
        />
      ) : !session ? (
        <LiveQuizLoadingScreen
          title="Sessiya ulanmoqda"
          description="WebSocket va zaxira polling orqali sessiya holati olinmoqda."
          compact
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)]">
          <div className="space-y-6">
            <LiveQuizPanel
              badge="Sessiya holati"
              title="Host paneli"
              subtitle="Kutish xonasi, savol, reyting va yakun holatlari shu sahifada boshqariladi."
              aside={<LiveQuizPhaseBadge status={session.status} />}
            >
              <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center">
                <LiveQuizTimerRing
                  remainingSeconds={countdown.remainingSeconds}
                  totalSeconds={countdown.totalSeconds}
                  label={currentQuestion ? "Savol taymeri" : "Kutish xonasi"}
                />

                <div className={cn(liveQuizAccentCardClass, "rounded-[1.6rem] p-5")}>
                  <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300">
                    Joriy bosqich
                  </p>
                  <p className={cn("mt-3 text-2xl font-extrabold", liveQuizHeadingClass)}>
                    {session.status === "question"
                      ? `Savol ${session.currentQuestionNumber}/${session.totalQuestions}`
                      : session.status === "leaderboard"
                        ? "Reyting"
                        : session.status === "finished"
                          ? "Yakunlandi"
                          : "Kutish xonasi"}
                  </p>
                  <p className={cn("mt-2 text-sm leading-6", liveQuizBodyClass)}>
                    {currentQuestion
                      ? `${formatTimeLabel(currentQuestion.timeLimitSeconds)} limit. ${session.joinedCount} ta ishtirokchi.`
                      : "Ishtirokchilar kirishini kuting va sessiyani boshlang."}
                  </p>
                </div>

                <div className="grid gap-3">
                  {session.status === "lobby" ? (
                    <button
                      type="button"
                      disabled={startMutation.isPending}
                      onClick={() => startMutation.mutate()}
                      className={liveQuizButtonPrimaryClass}
                    >
                      {startMutation.isPending ? (
                        <ArrowPathIcon className="h-4 w-4 animate-spin" />
                      ) : (
                        <PlayIcon className="h-4 w-4" />
                      )}
                      Sessiyani boshlash
                    </button>
                  ) : session.status !== "finished" ? (
                    <button
                      type="button"
                      disabled={advanceMutation.isPending}
                      onClick={() => advanceMutation.mutate()}
                      className={liveQuizButtonPrimaryClass}
                    >
                      {advanceMutation.isPending ? (
                        <ArrowPathIcon className="h-4 w-4 animate-spin" />
                      ) : (
                        <BoltIcon className="h-4 w-4" />
                      )}
                      Keyingi bosqich
                    </button>
                  ) : (
                    <div className={cn(liveQuizEmeraldCardClass, "rounded-[1.4rem] px-5 py-4 text-center text-xs font-extrabold text-emerald-700 dark:text-emerald-300")}>
                      Sessiya yakunlandi
                    </div>
                  )}
                </div>
              </div>
            </LiveQuizPanel>

            <LiveQuizPanel
              badge="Savol bosqichi"
              title={currentQuestion ? currentQuestion.text : "Kutish xonasi holati"}
              subtitle={
                currentQuestion
                  ? `Savol ${session.currentQuestionNumber}/${session.totalQuestions}`
                  : "Savollar hali ekranga chiqmagan."
              }
            >
              {currentQuestion ? (
                <div className="space-y-4">
                  {currentQuestion.imageUrl ? (
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.text}
                      className="h-56 w-full rounded-[1.7rem] object-cover"
                    />
                  ) : null}
                  <div className="grid gap-3 md:grid-cols-2">
                    {safeArray(currentQuestion.choices).map((choice, index) => (
                      <div
                        key={choice.id ?? `${choice.text}-${index}`}
                        className={cn(liveQuizSoftCardClass, "rounded-[1.4rem] p-4")}
                      >
                        <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                          Variant {index + 1}
                        </p>
                        <p className={cn("mt-3 text-lg font-extrabold", liveQuizHeadingClass)}>{choice.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <LiveQuizEmptyState
                  title="Kutish xonasi ochiq"
                  description="Kod tarqating, ishtirokchilar kirgach `Sessiyani boshlash` ni bosing."
                />
              )}
            </LiveQuizPanel>

            <LiveQuizPanel
              badge="Savol xulosasi"
              title="Javob statistikasi"
              subtitle="Tizim hisoblagan jonli xulosa."
            >
              <LiveQuizQuestionSummary summary={session.questionSummary} />
            </LiveQuizPanel>
          </div>

          <div className="space-y-6">
            <LiveQuizPanel
              badge="Kutish xonasi"
              title="Ishtirokchilar"
              subtitle="O'qituvchi yoki admin boshqaruvchi ko'rinishida jonli ishtirokchilar ro'yxati."
            >
              <LiveQuizParticipantsList participants={participants} />
            </LiveQuizPanel>

            <LiveQuizPanel
              badge="Reytinglar"
              title="Reyting"
              subtitle="Sessiya natijalari bosqichma-bosqich yangilanadi."
            >
              <LiveQuizLeaderboard leaderboard={session.leaderboard} />
            </LiveQuizPanel>
          </div>
        </div>
      )}
    </div>
  );
}


