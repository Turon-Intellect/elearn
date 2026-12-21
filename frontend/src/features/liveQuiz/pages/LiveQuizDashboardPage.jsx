import {
  BoltIcon,
  PlayCircleIcon,
  QueueListIcon,
  RocketLaunchIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import liveQuizApi from "../services/liveQuizApi.js";
import { useLiveQuizStatsSocket, LIVE_QUIZ_STATS_QUERY_KEY } from "../hooks/useLiveQuizStatsSocket.js";
import {
  canManageLiveQuiz,
  getStoredLiveQuizUser,
} from "../utils/liveQuizAuth.js";
import {
  normalizeLiveQuizStats,
  normalizeLiveQuizTemplate,
  safeArray,
} from "../utils/liveQuizNormalizers.js";
import { formatNumber } from "../utils/liveQuizFormatters.js";
import {
  LiveQuizCategoryUsageList,
  LiveQuizMetricCard,
  LiveQuizPanel,
  LiveQuizTemplateCard,
} from "../components/LiveQuizCards.jsx";
import { LiveQuizConnectionBadge } from "../components/LiveQuizSessionView.jsx";
import {
  LiveQuizEmptyState,
  LiveQuizErrorState,
  LiveQuizLoadingScreen,
} from "../components/LiveQuizStates.jsx";
import { cn } from "../utils/liveQuizFormatters.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonPrimaryClass,
  liveQuizHeadingClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export default function LiveQuizDashboardPage() {
  const navigate = useNavigate();
  const currentUser = getStoredLiveQuizUser();
  const canManage = canManageLiveQuiz(currentUser);

  const statsQuery = useQuery({
    queryKey: LIVE_QUIZ_STATS_QUERY_KEY,
    queryFn: async () => normalizeLiveQuizStats((await liveQuizApi.getStats()).data),
  });

  const templatesQuery = useQuery({
    queryKey: ["liveQuizTemplates"],
    queryFn: async () =>
      safeArray((await liveQuizApi.getLiveQuizzes()).data).map(
        normalizeLiveQuizTemplate,
      ),
  });

  const statsSocket = useLiveQuizStatsSocket(statsQuery.isSuccess);

  if (statsQuery.isLoading && templatesQuery.isLoading) {
    return (
      <LiveQuizLoadingScreen
        title="Jonli test paneli tayyorlanmoqda"
        description="Statistika va test shablonlari yuklanmoqda."
      />
    );
  }

  if (statsQuery.isError && templatesQuery.isError) {
    return (
      <LiveQuizErrorState
        title="Dashboard yuklanmadi"
        description={
          statsQuery.error?.message ||
          templatesQuery.error?.message ||
          "Jonli test ma'lumotlari olinmadi."
        }
        onAction={() => {
          void statsQuery.refetch();
          void templatesQuery.refetch();
        }}
      />
    );
  }

  const stats = statsQuery.data ?? normalizeLiveQuizStats({});
  const templates = templatesQuery.data ?? [];

  const metricCards = [
    {
      label: "Yaratgan o'qituvchilar",
      value: formatNumber(stats.teachersCreatedCount),
      helper: "Jonli test yaratgan o'qituvchilar soni",
      icon: UserGroupIcon,
      tone: "cyan",
    },
    {
      label: "Test shablonlari",
      value: formatNumber(stats.totalQuizzesCreated),
      helper: "Jami yaratilgan jonli test shablonlari",
      icon: QueueListIcon,
      tone: "amber",
    },
    {
      label: "Boshlangan sessiyalar",
      value: formatNumber(stats.totalSessionsLaunched),
      helper: "Boshlangan sessiyalar soni",
      icon: RocketLaunchIcon,
      tone: "emerald",
    },
    {
      label: "Ishtirokchi qo'shilishlari",
      value: formatNumber(stats.totalParticipantJoins),
      helper: "Kutish xonalariga umumiy qo'shilishlar",
      icon: PlayCircleIcon,
      tone: "amber",
    },
  ];

  return (
    <div className="space-y-6">
      <LiveQuizPanel
        badge="Dashboard"
        title="Jonli test boshqaruv markazi"
        subtitle="Bu sahifa dashboardning light va dark tizimiga moslandi: light'da oq panel va yengil border, dark'da esa chuqur `slate` surface ishlatiladi. Statistika, shablonlar va qo'shilish oqimi shu til bilan boshqariladi."
        aside={
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <LiveQuizConnectionBadge
              connectionStatus={statsSocket.connectionStatus}
              transport={statsSocket.connectionStatus === "connected" ? "websocket" : "polling"}
            />
            <div className={cn(liveQuizAccentCardClass, "rounded-xl px-4 py-3")}>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#163f8f] dark:text-sky-300">
                Faol sessiyalar
              </p>
              <p className={cn("mt-2 text-3xl font-bold", liveQuizHeadingClass)}>
                {formatNumber(stats.activeSessions)}
              </p>
            </div>
          </div>
        }
      >
        <div className="grid gap-4 xl:grid-cols-4">
          {metricCards.map((item) => (
            <LiveQuizMetricCard
              key={item.label}
              icon={item.icon}
              label={item.label}
              value={item.value}
              helper={item.helper}
              tone={item.tone}
            />
          ))}
        </div>
      </LiveQuizPanel>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(320px,0.95fr)]">
        <div className="space-y-6">
          <LiveQuizPanel
            badge={canManage ? "O'qituvchi maydoni" : "Ishtirokchi maydoni"}
            title={canManage ? "Shablonlar kutubxonasi" : "Jonli o'yinga qo'shilish"}
            subtitle={
              canManage
                ? "O'qituvchi yoki admin uchun yaratish, tahrirlash va boshqaruv oqimlari shu yerda boshlanadi."
                : "Talaba foydalanuvchi kod orqali mavjud o'yinga qo'shiladi."
            }
            aside={
              <button
                type="button"
                onClick={() => navigate(canManage ? "/live-quiz/create" : "/live-quiz/join")}
                className={liveQuizButtonPrimaryClass}
              >
                {canManage ? (
                  <>
                    <BoltIcon className="h-4 w-4" />
                    Jonli test yaratish
                  </>
                ) : (
                  <>
                    <PlayCircleIcon className="h-4 w-4" />
                    O'yinga qo'shilish
                  </>
                )}
              </button>
            }
          >
            {templatesQuery.isError ? (
              <LiveQuizErrorState
                title="Shablonlar ro'yxati yuklanmadi"
                description={templatesQuery.error?.message || "Shablonlar olinmadi."}
                onAction={() => void templatesQuery.refetch()}
              />
            ) : templates.length > 0 ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {templates.map((quiz) => (
                  <LiveQuizTemplateCard
                    key={quiz.id}
                    quiz={quiz}
                    onEdit={() => navigate(`/live-quiz/${quiz.id}/edit`)}
                    onHost={() => navigate(`/live-quiz/${quiz.id}/host`)}
                  />
                ))}
              </div>
            ) : (
              <LiveQuizEmptyState
                title="Jonli testlar hali yo'q"
                description="Birinchi shablonni yaratib, alohida boshqaruv sahifasidan sessiyani boshlang."
                actionLabel={canManage ? "Jonli test yaratish" : undefined}
                onAction={canManage ? () => navigate("/live-quiz/create") : undefined}
              />
            )}
          </LiveQuizPanel>
        </div>

        <div className="space-y-6">
          <LiveQuizPanel
            badge="Umumiy taqsimot"
            title="Kategoriya ishlatilishi"
            subtitle="Qaysi fanlar jonli testda ko'proq ishlatilganini ko'rsatadi."
          >
            {stats.categoryUsage.length > 0 ? (
              <LiveQuizCategoryUsageList items={stats.categoryUsage} />
            ) : (
              <LiveQuizEmptyState
                title="Foydalanish hali bo'sh"
                description="Sessiyalar ishga tushgach kategoriya ishlatilishi shu yerda ko'rinadi."
              />
            )}
          </LiveQuizPanel>
        </div>
      </div>
    </div>
  );
}


