import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getCurrentUserQueryOptions } from "../../../Hooks/useGetCurrentUser";
import { ensureApiBase } from "../../../services/apiBase.js";
import { clearStoredSession, saveStoredTokens } from "../../../services/tokenStorage.js";
import {
  ArrowPathIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import LoginMediaSidebar from "./LoginMediaSidebar.jsx";
import CameraCaptureDialog from "../../Companents/FaceId/CameraCaptureDialog.jsx";
import AuthenticatorChallenge from "../../../features/intellect/AuthenticatorChallenge.jsx";

const SIDEBAR_ITEM_HEIGHT = 146;
const SIDEBAR_ITEM_GAP = 12;
const SIDEBAR_REPEAT_FACTOR = 18;
const SIDEBAR_STEP = SIDEBAR_ITEM_HEIGHT + SIDEBAR_ITEM_GAP;
const SIDEBAR_SCROLL_SPEED = 12;
const SIDEBAR_HOVER_SCROLL_SPEED = 5;
const SIDEBAR_PREVIEW_RANGE = "#t=0,5";
const FindUserModal = lazy(() => import("./Find_user"));
const MediaPreviewModal = lazy(() => import("../../Companents/Media/MediaPreviewModal.jsx"));

const getLoginSidebarItems = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.value)) return payload.value;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
};

const normalizeIndex = (value, total) => {
  if (!total) return 0;
  return ((value % total) + total) % total;
};

const getSidebarPreviewSrc = (source) => {
  if (!source) return "";
  return `${source.split("#")[0]}${SIDEBAR_PREVIEW_RANGE}`;
};

export default function Login() {
  const [authChallenge, setAuthChallenge] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const api = ensureApiBase();
  const sidebarRef = useRef(null);
  const sidebarVideoRefs = useRef(new Map());
  const sidebarHoverStateRef = useRef(false);
  const activeSidebarVideoKeyRef = useRef(null);
  const sidebarScrollPositionRef = useRef(0);
  const sidebarTargetScrollPositionRef = useRef(0);
  const sidebarCursorRef = useRef(0);
  const { register, handleSubmit, setValue } = useForm();
  const [isDisabled, setIsDisabled] = useState(false);
  const [faceChallenge, setFaceChallenge] = useState(null);
  const [faceError, setFaceError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isFinderOpen, setIsFinderOpen] = useState(false);
  const [sidebarCursor, setSidebarCursor] = useState(0);
  const [openedMedia, setOpenedMedia] = useState(null);
  const [shouldRotateSidebar, setShouldRotateSidebar] = useState(false);

  const sidebarQuery = useQuery({
    queryKey: ["loginSidebarMedia"],
    staleTime: 1000 * 60 * 5,
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await axios.get(`${api}/api/elon/`, { signal });
      return getLoginSidebarItems(response.data);
    },
  });

  const sidebarItems = useMemo(() => sidebarQuery.data ?? [], [sidebarQuery.data]);
  const repeatedSidebarItems = useMemo(
    () =>
      shouldRotateSidebar
        ? Array.from(
            { length: sidebarItems.length * SIDEBAR_REPEAT_FACTOR },
            (_, virtualIndex) => ({
              item: sidebarItems[virtualIndex % sidebarItems.length],
              virtualIndex,
              actualIndex: virtualIndex % sidebarItems.length,
            }),
          )
        : sidebarItems.map((item, actualIndex) => ({
            item,
            virtualIndex: actualIndex,
            actualIndex,
          })),
    [shouldRotateSidebar, sidebarItems],
  );

  useEffect(() => {
    if (!sidebarItems.length) {
      startTransition(() => {
        setShouldRotateSidebar(false);
      });
      return undefined;
    }

    const sidebarElement = sidebarRef.current;
    if (!sidebarElement) return undefined;

    const measureSidebar = () => {
      const viewportHeight = sidebarElement.clientHeight;
      if (!viewportHeight) return;

      const contentHeight =
        sidebarItems.length * SIDEBAR_ITEM_HEIGHT +
        Math.max(0, sidebarItems.length - 1) * SIDEBAR_ITEM_GAP +
        24;

      startTransition(() => {
        setShouldRotateSidebar(contentHeight > viewportHeight + 1);
      });
    };

    measureSidebar();
    const handleResize = () => measureSidebar();
    window.addEventListener("resize", handleResize);

    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", handleResize);
    }

    const observer = new ResizeObserver(() => measureSidebar());
    observer.observe(sidebarElement);
    return () => {
      window.removeEventListener("resize", handleResize);
      observer.disconnect();
    };
  }, [sidebarItems.length]);

  useEffect(() => {
    if (!sidebarItems.length) {
      sidebarScrollPositionRef.current = 0;
      sidebarTargetScrollPositionRef.current = 0;
      sidebarCursorRef.current = 0;
      startTransition(() => {
        setSidebarCursor(0);
      });
      return;
    }

    const initialCursor = shouldRotateSidebar ? sidebarItems.length * 5 : 0;
    sidebarCursorRef.current = initialCursor;
    sidebarScrollPositionRef.current = initialCursor * SIDEBAR_STEP;
    sidebarTargetScrollPositionRef.current = sidebarScrollPositionRef.current;
    startTransition(() => {
      setSidebarCursor(initialCursor);
    });

    if (sidebarRef.current) {
      sidebarRef.current.scrollTop = sidebarScrollPositionRef.current;
    }
  }, [sidebarItems.length, shouldRotateSidebar]);

  useEffect(() => {
    const sidebarElement = sidebarRef.current;
    if (!sidebarElement || !shouldRotateSidebar || sidebarItems.length < 2) return undefined;

    const lowerBound = sidebarItems.length * 3;
    const upperBound = sidebarItems.length * 13;
    const smoothingDivisor = 180;
    let frameId = 0;
    let lastTimestamp = 0;

    const animateSidebar = (timestamp) => {
      if (!lastTimestamp) lastTimestamp = timestamp;
      const delta = timestamp - lastTimestamp;
      lastTimestamp = timestamp;

      const scrollSpeed = sidebarHoverStateRef.current
        ? SIDEBAR_HOVER_SCROLL_SPEED
        : SIDEBAR_SCROLL_SPEED;

      sidebarTargetScrollPositionRef.current += (scrollSpeed * delta) / 1000;
      let targetCursorValue = sidebarTargetScrollPositionRef.current / SIDEBAR_STEP;

      if (targetCursorValue <= lowerBound || targetCursorValue >= upperBound) {
        const baseIndex = Math.floor(targetCursorValue);
        const fractionalOffset = targetCursorValue - baseIndex;
        const normalizedCursorValue =
          sidebarItems.length * 7 +
          normalizeIndex(baseIndex, sidebarItems.length) +
          fractionalOffset;
        const shift = (normalizedCursorValue - targetCursorValue) * SIDEBAR_STEP;
        targetCursorValue = normalizedCursorValue;
        sidebarTargetScrollPositionRef.current = targetCursorValue * SIDEBAR_STEP;
        sidebarScrollPositionRef.current += shift;
      }

      const easing = 1 - Math.exp(-delta / smoothingDivisor);
      sidebarScrollPositionRef.current +=
        (sidebarTargetScrollPositionRef.current - sidebarScrollPositionRef.current) * easing;

      const cursorValue = sidebarScrollPositionRef.current / SIDEBAR_STEP;
      sidebarElement.scrollTop = sidebarScrollPositionRef.current;

      const nextCursor = Math.round(cursorValue);
      if (nextCursor !== sidebarCursorRef.current) {
        sidebarCursorRef.current = nextCursor;
        startTransition(() => {
          setSidebarCursor(nextCursor);
        });
      }

      frameId = window.requestAnimationFrame(animateSidebar);
    };

    frameId = window.requestAnimationFrame(animateSidebar);
    return () => window.cancelAnimationFrame(frameId);
  }, [sidebarItems.length, shouldRotateSidebar]);

  useEffect(() => {
    if (!openedMedia) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") setOpenedMedia(null);
    };

    window.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [openedMedia]);

  const onSubmit = async (data) => {
    if (isDisabled) return;

    setIsDisabled(true);
    const toastId = toast.loading("Yuklanmoqda...");
    let didReceiveTokens = false;

    try {
      const response = data.__tokens ? { data: data.__tokens } : await axios.post(`${api}/api/token/`, data);
      await queryClient.cancelQueries();
      queryClient.clear();
      saveStoredTokens(response.data);
      didReceiveTokens = true;
      const user = await queryClient.fetchQuery({
        ...getCurrentUserQueryOptions(response.data.access),
        staleTime: 0,
      });

      localStorage.setItem("data", JSON.stringify(user));

      toast.success("Muvaffaqiyatli kirdingiz!", { id: toastId });
      navigate("/");
    } catch (e) {
      if (didReceiveTokens) clearStoredSession();
      setIsDisabled(false);
      if (e.response?.status === 428 && e.response.data?.challenge_id) {
        setFaceChallenge(null);
        setAuthChallenge(e.response.data);
        toast.dismiss(toastId);
        return;
      }
      if (e.response?.data?.face_id_required === true || String(e.response?.data?.face_id_required).toLowerCase() === "true") {
        setFaceChallenge({ hemis_id: data.hemis_id, password: data.password });
        setFaceError(data.selfie_base64 ? e.response.data.detail : "");
        toast.dismiss(toastId);
        return;
      }
      toast.error(e.response?.data?.detail || e.response?.data?.message || "Kirishda xatolik yuz berdi.", { id: toastId });
    }
  };

  const resetSidebarVideo = useCallback((videoElement) => {
    if (!videoElement) return;
    videoElement.pause();

    try {
      videoElement.currentTime = 0;
    } catch {
      // Ignore reset errors for detached preview videos.
    }

    if (videoElement.getAttribute("src")) {
      videoElement.removeAttribute("src");
      videoElement.load();
    }

    videoElement.classList.remove("opacity-100");
    videoElement.classList.add("opacity-0");
  }, []);

  const setActiveSidebarVideo = useCallback((nextKey) => {
    const previousKey = activeSidebarVideoKeyRef.current;
    if (previousKey === nextKey) return;

    if (previousKey !== null) {
      resetSidebarVideo(sidebarVideoRefs.current.get(previousKey));
    }

    activeSidebarVideoKeyRef.current = nextKey;
    if (nextKey === null) return;

    const nextVideo = sidebarVideoRefs.current.get(nextKey);
    if (!nextVideo) return;

    const previewSrc = getSidebarPreviewSrc(nextVideo.dataset.previewSrc);
    if (previewSrc && nextVideo.getAttribute("src") !== previewSrc) {
      nextVideo.src = previewSrc;
      nextVideo.load();
    }

    try {
      nextVideo.currentTime = 0;
    } catch {
      // Ignore reset errors when preview video is not ready yet.
    }

    const playPromise = nextVideo.play();
    if (typeof playPromise?.catch === "function") {
      playPromise.catch(() => {});
    }
  }, [resetSidebarVideo]);

  const handleOpenMedia = useCallback(
    (item) => {
      if (!item?.video && !item?.rasm) return;
      sidebarHoverStateRef.current = false;
      setActiveSidebarVideo(null);
      setOpenedMedia(item);
    },
    [setActiveSidebarVideo],
  );

  const handleSidebarMediaEnter = useCallback(
    (virtualIndex, isVideo) => {
      setActiveSidebarVideo(isVideo ? virtualIndex : null);
    },
    [setActiveSidebarVideo],
  );

  const handleSidebarWheel = useCallback(
    (event) => {
      if (!shouldRotateSidebar || !sidebarItems.length) return;
      event.preventDefault();
      if (Math.abs(event.deltaY) < 4) return;
      sidebarTargetScrollPositionRef.current +=
        (event.deltaY > 0 ? 1 : -1) * SIDEBAR_STEP;
    },
    [shouldRotateSidebar, sidebarItems.length],
  );

  const handleSidebarMouseEnter = useCallback(() => {
    sidebarHoverStateRef.current = true;
  }, []);

  const handleSidebarMouseLeave = useCallback(() => {
    sidebarHoverStateRef.current = false;
    setActiveSidebarVideo(null);
  }, [setActiveSidebarVideo]);

  const handleCloseFinder = useCallback(() => {
    setIsFinderOpen(false);
  }, []);

  const handleCloseOpenedMedia = useCallback(() => {
    setOpenedMedia(null);
  }, []);

  useEffect(() => {
    const videoRefs = sidebarVideoRefs.current;
    return () => {
      sidebarHoverStateRef.current = false;
      videoRefs.forEach((videoElement) => resetSidebarVideo(videoElement));
      activeSidebarVideoKeyRef.current = null;
    };
  }, [resetSidebarVideo]);

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-transparent transition-colors duration-700 select-none">
      <LoginMediaSidebar
        handleOpenMedia={handleOpenMedia}
        handleSidebarMediaEnter={handleSidebarMediaEnter}
        handleSidebarWheel={handleSidebarWheel}
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        repeatedSidebarItems={repeatedSidebarItems}
        setActiveSidebarVideo={setActiveSidebarVideo}
        shouldRotateSidebar={shouldRotateSidebar}
        sidebarCursor={sidebarCursor}
        sidebarItemHeight={SIDEBAR_ITEM_HEIGHT}
        sidebarItems={sidebarItems}
        sidebarQuery={sidebarQuery}
        sidebarRef={sidebarRef}
        sidebarVideoRefs={sidebarVideoRefs}
      />

      <div className="pointer-events-none relative z-10 mx-auto flex min-h-dvh w-full items-center justify-center px-2 py-2 sm:px-3 sm:py-3">
        <div className="pointer-events-auto w-full max-w-130">
          <div className="w-full rounded-[2.2rem] border border-white/70 bg-white/90 p-3 shadow-[0_20px_60px_-25px_rgba(0,0,0,0.35)] backdrop-blur-xl dark:border-white/15 dark:bg-zinc-950/88 dark:shadow-[0_20px_60px_-20px_rgba(0,0,0,0.65)] sm:p-4 lg:p-6">
            <div className="mb-8 text-center">
              <img
                src="/ak-black.png"
                className="mx-auto mb-5 w-20 opacity-95 sm:w-30 lg:w-38 dark:hidden"
                alt="AK Logo"
              />
              <img
                src="/ak-white.png"
                className="mx-auto mb-5 hidden w-20 opacity-95 sm:w-30 lg:w-38 dark:block"
                alt="AK Logo"
              />
              <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">
                O'quv platformasi
              </h1>
              <p className="text-[12px] font-medium text-slate-600 dark:text-slate-300/85">
                Portaldan foydalanish uchun kiring
              </p>
            </div>

            {faceChallenge ? <CameraCaptureDialog busy={isDisabled} error={faceError} onClose={() => { setFaceChallenge(null); setFaceError(""); }} onCapture={(selfie) => void onSubmit({ ...faceChallenge, selfie_base64: selfie })} /> : null}
            {authChallenge && <AuthenticatorChallenge challenge={authChallenge} onCancel={() => setAuthChallenge(null)} onSuccess={tokens => { setAuthChallenge(null); void onSubmit({ __tokens: tokens }); }} />}
            <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
              <div className="space-y-2">
                <label className="text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                  Hemis ID
                </label>
                <div className="group relative">
                  <UserIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500/85 group-focus-within:text-slate-900 dark:text-slate-400 dark:group-focus-within:text-white" />
                  <input
                    {...register("hemis_id", { required: true })}
                    className="block w-full rounded-xl border border-slate-200/95 bg-white py-3 pl-12 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-black/35 dark:text-white dark:focus:border-white/60"
                    placeholder="HEMIS ID"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsFinderOpen(true)}
                  className="text-[11px] font-semibold text-amber-700 transition-colors hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  HEMIS ID olish / parol yangilash
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                  Parol
                </label>
                <div className="group relative">
                  <LockClosedIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500/85 group-focus-within:text-slate-900 dark:text-slate-400 dark:group-focus-within:text-white" />
                  <input
                    type={showPassword ? "text" : "password"}
                    {...register("password", { required: true })}
                    className="block w-full rounded-xl border border-slate-200/95 bg-white py-3 pl-12 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-black/35 dark:text-white dark:focus:border-white/60"
                    placeholder="********"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-300"
                  >
                    {showPassword ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <button className="w-full rounded-lg bg-black py-2 font-semibold text-white shadow-lg transition-all hover:bg-slate-800 active:scale-[0.995] dark:border dark:border-white/30 dark:bg-white dark:text-black dark:hover:bg-slate-200">
                {isDisabled ? <ArrowPathIcon className="mx-auto h-5 w-5 animate-spin" /> : "Kirish"}
              </button>
            </form>

            <div className="mt-10 border-t border-slate-200/90 pt-6 text-center dark:border-slate-700">
              <p className="text-[9px] font-semibold text-slate-600 dark:text-slate-400">
                (C) 2026 O'zbekiston Respublikasi IIV
              </p>
            </div>
          </div>
        </div>
      </div>

      {isFinderOpen ? (
        <Suspense fallback={null}>
          <FindUserModal
            isOpen={isFinderOpen}
            onClose={handleCloseFinder}
            onSelectUser={(student) => {
              setValue("hemis_id", student?.hemis_id ? String(student.hemis_id) : "", {
                shouldDirty: true,
                shouldValidate: true,
              });
              setIsFinderOpen(false);
            }}
          />
        </Suspense>
      ) : null}

      {openedMedia ? (
        <Suspense fallback={null}>
          <MediaPreviewModal media={openedMedia} onClose={handleCloseOpenedMedia} />
        </Suspense>
      ) : null}
    </div>
  );
}
