import {
  MagnifyingGlassIcon,
  PlayCircleIcon,
} from "@heroicons/react/24/outline";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import useTestFaceEntry from "../../../Hooks/useTestFaceEntry.jsx";
import { markLiveQuizEntry } from "../utils/liveQuizEntry.js";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LiveQuizPanel, LiveQuizStatusBadge } from "../components/LiveQuizCards.jsx";
import {
  LiveQuizCodeDisplay,
  LiveQuizPhaseBadge,
} from "../components/LiveQuizSessionView.jsx";
import { LiveQuizEmptyState } from "../components/LiveQuizStates.jsx";
import liveQuizApi from "../services/liveQuizApi.js";
import {
  getLiveQuizUserDisplayName,
  getStoredLiveQuizUser,
} from "../utils/liveQuizAuth.js";
import { cn, normalizeGameCodeInput } from "../utils/liveQuizFormatters.js";
import { normalizeLiveQuizSession } from "../utils/liveQuizNormalizers.js";
import {
  getStoredJoinProfile,
  setStoredJoinProfile,
} from "../utils/liveQuizStorage.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSecondaryClass,
  liveQuizCodeInputStyle,
  liveQuizHeadingClass,
  liveQuizInputClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

export default function LiveQuizJoinPage() {
  const faceEntry = useTestFaceEntry();
  const navigate = useNavigate();
  const storedProfile = getStoredJoinProfile();
  const defaultDisplayName = getLiveQuizUserDisplayName(getStoredLiveQuizUser());
  const [code, setCode] = useState(storedProfile?.code || "");
  const [displayName, setDisplayName] = useState(
    storedProfile?.displayName || defaultDisplayName,
  );
  const [gamePreview, setGamePreview] = useState(null);

  const findGameMutation = useMutation({
    mutationFn: (nextCode) => liveQuizApi.findGame(nextCode),
    onSuccess: (response) => {
      setGamePreview(normalizeLiveQuizSession(response.data));
      toast.success("O'yin topildi.");
    },
    onError: (error) => {
      setGamePreview(null);
      toast.error(error.message || "O'yin topilmadi.");
    },
  });

  const joinMutation = useMutation({
    mutationFn: () =>
      faceEntry.run(() => liveQuizApi.joinLiveQuiz({
        code,
        display_name: String(displayName).trim(),
      })),
    onSuccess: (response) => {
      setStoredJoinProfile({ code, displayName });
      markLiveQuizEntry(code);
      navigate(`/live-quiz/play/${code}`, {
        state: {
          session: response.data,
          displayName,
        },
      });
    },
    onError: (error) => {
      if (error.code === "FACE_ID_CANCELLED") return;
      toast.error(error.message || "Lobbyga qo'shilishda xatolik.");
    },
  });

  const handleFindGame = () => {
    if (code.length !== 6) {
      toast.error("6 xonali kod kiriting.");
      return;
    }

    void findGameMutation.mutate(code);
  };

  const handleJoinGame = () => {
    if (code.length !== 6) {
      toast.error("6 xonali kod kiriting.");
      return;
    }

    if (!String(displayName).trim()) {
      toast.error("Ko'rinadigan nomni kiriting.");
      return;
    }

    void joinMutation.mutate();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
      {faceEntry.dialog}
      <LiveQuizPanel
        badge="Topish / qo'shilish"
        title="O'yin kodini kiriting"
        subtitle="Talaba yoki ishtirokchi 6 xonali kod bilan mavjud jonli sessiyaga qo'shiladi."
      >
        <div className={cn(liveQuizAccentCardClass, "rounded-[2rem] p-5 sm:p-6")}>
          <div className="grid gap-4">
            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                6 xonali kod
              </span>
              <input
                value={code}
                onChange={(event) => setCode(normalizeGameCodeInput(event.target.value))}
                inputMode="numeric"
                placeholder="123456"
                style={liveQuizCodeInputStyle}
                className={cn(
                  liveQuizInputClass,
                  "mt-3 rounded-[1.7rem] px-5 py-5 text-center text-4xl font-extrabold",
                  liveQuizHeadingClass,
                )}
              />
            </label>

            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Ko'rinadigan nom
              </span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Ali"
                className={cn(liveQuizInputClass, "mt-3 rounded-[1.4rem] px-4 py-4")}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleFindGame}
                disabled={findGameMutation.isPending}
                className={cn(liveQuizButtonSecondaryClass, "rounded-[1.4rem]")}
              >
                <MagnifyingGlassIcon className="h-4 w-4" />
                O'yinni tekshirish
              </button>

              <button
                type="button"
                onClick={handleJoinGame}
                disabled={joinMutation.isPending}
                className={cn(liveQuizButtonPrimaryClass, "rounded-[1.4rem]")}
              >
                <PlayCircleIcon className="h-4 w-4" />
                Kutish xonasiga kirish
              </button>
            </div>
          </div>
        </div>
      </LiveQuizPanel>

      <div className="space-y-6">
        {gamePreview ? (
          <>
            <LiveQuizPanel
              badge="O'yin topildi"
              title={gamePreview.quiz?.title || "Jonli test"}
              subtitle={gamePreview.quiz?.teacherName || "O'qituvchi ma'lumoti mavjud emas"}
              aside={<LiveQuizPhaseBadge status={gamePreview.status} />}
            >
              <div className="grid gap-4">
                <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
                  <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                    Fan
                  </p>
                  <p className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>
                    {gamePreview.quiz?.subjectName}
                  </p>
                </div>
                <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
                  <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                    Ishtirokchilar
                  </p>
                  <p className={cn("mt-3 text-xl font-extrabold", liveQuizHeadingClass)}>
                    {gamePreview.joinedCount}
                  </p>
                </div>
                <div className={cn(liveQuizSoftCardClass, "rounded-[1.5rem] p-4")}>
                  <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                    Sessiya holati
                  </p>
                  <div className="mt-3">
                    <LiveQuizStatusBadge status={gamePreview.status} />
                  </div>
                </div>
              </div>
            </LiveQuizPanel>

            <LiveQuizCodeDisplay code={code} />
          </>
        ) : (
          <LiveQuizEmptyState
            title="Kod bo'yicha o'yinni toping"
            description="Avval `O'yinni tekshirish` tugmasi bilan sessiya mavjudligini tekshiring. Keyin `Kutish xonasiga kirish` orqali to'liq ekranli player sahifasi ochiladi."
          />
        )}

        <LiveQuizPanel
          badge="Ishtirokchi tajribasi"
          title="Nimani kutish mumkin"
          subtitle="Qo'shilgach to'liq ekran, katta rangli javob kartalari va jonli reyting ko'rinadi."
        >
          <div className="grid gap-3">
            {[
              "Javob yuborilgach javob kartasi faolsiz bo'ladi va kutish holati ko'rinadi.",
              "Reyting har savoldan keyin avtomatik yangilanadi.",
              "Yakuniy holatda o'rin va podium ko'rsatiladi.",
            ].map((item) => (
              <div
                key={item}
                className={cn(liveQuizSoftCardClass, liveQuizBodyClass, "rounded-[1.35rem] px-4 py-3 text-sm leading-6")}
              >
                {item}
              </div>
            ))}
          </div>
        </LiveQuizPanel>
      </div>
    </div>
  );
}


