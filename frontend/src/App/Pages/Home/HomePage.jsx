import axios from "axios";
import { useQuery } from "@tanstack/react-query";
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
import { useNavigate } from "react-router-dom";
import { ensureApiBase } from "../../../services/apiBase.js";
import HomeMediaCarousel from "./components/HomeMediaCarousel.jsx";

const HOME_CAROUSEL_ITEM_GAP = 16;
const HOME_CAROUSEL_REPEAT_FACTOR = 18;
const HOME_CAROUSEL_SCROLL_SPEED = 24;
const HOME_CAROUSEL_HOVER_SCROLL_SPEED = 8;
const HOME_CAROUSEL_PREVIEW_RANGE = "#t=0,5";
const MediaPreviewModal = lazy(() => import("../../Companents/Media/MediaPreviewModal.jsx"));

const getHomeMediaItems = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.value)) return payload.value;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
};

const normalizeIndex = (value, total) => {
  if (!total) return 0;
  return ((value % total) + total) % total;
};

const getCarouselPreviewSrc = (source) => {
  if (!source) return "";
  return `${source.split("#")[0]}${HOME_CAROUSEL_PREVIEW_RANGE}`;
};

function HomePage() {
  const navigate = useNavigate();
  const api = ensureApiBase();
  const carouselRef = useRef(null);
  const carouselVideoRefs = useRef(new Map());
  const carouselHoverStateRef = useRef(false);
  const activeCarouselVideoKeyRef = useRef(null);
  const openedMediaVideoRef = useRef(null);
  const carouselStepRef = useRef(0);
  const carouselScrollPositionRef = useRef(0);
  const carouselTargetScrollPositionRef = useRef(0);
  const carouselCursorRef = useRef(0);
  const [openedMedia, setOpenedMedia] = useState(null);
  const [carouselCursor, setCarouselCursor] = useState(0);
  const [shouldRotateCarousel, setShouldRotateCarousel] = useState(false);

  const mediaQuery = useQuery({
    queryKey: ["homeMediaCarousel"],
    staleTime: 1000 * 60 * 5,
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await axios.get(`${api}/api/elon/`, { signal });
      return getHomeMediaItems(response.data);
    },
  });

  const mediaItems = useMemo(() => mediaQuery.data ?? [], [mediaQuery.data]);
  const highlightedActualIndex = useMemo(
    () => (mediaItems.length ? normalizeIndex(carouselCursor + 2, mediaItems.length) : 0),
    [carouselCursor, mediaItems.length],
  );
  const repeatedMediaItems = useMemo(
    () =>
      shouldRotateCarousel
        ? Array.from(
            { length: mediaItems.length * HOME_CAROUSEL_REPEAT_FACTOR },
            (_, virtualIndex) => ({
              item: mediaItems[virtualIndex % mediaItems.length],
              virtualIndex,
              actualIndex: virtualIndex % mediaItems.length,
            }),
          )
        : mediaItems.map((item, actualIndex) => ({
            item,
            virtualIndex: actualIndex,
            actualIndex,
          })),
    [mediaItems, shouldRotateCarousel],
  );

  useEffect(() => {
    if (!mediaItems.length) {
      const frameId = window.requestAnimationFrame(() => {
        startTransition(() => {
          setShouldRotateCarousel(false);
        });
      });

      return () => window.cancelAnimationFrame(frameId);
    }

    const carouselElement = carouselRef.current;
    if (!carouselElement) return undefined;

    let frameId = 0;

    const measureCarousel = () => {
      const firstCard = carouselElement.querySelector('[data-home-carousel-card="true"]');
      const viewportWidth = carouselElement.clientWidth;
      const cardWidth = firstCard?.getBoundingClientRect().width ?? 0;

      if (!viewportWidth || !cardWidth) return;

      const step = cardWidth + HOME_CAROUSEL_ITEM_GAP;
      carouselStepRef.current = step;

      const totalWidth =
        mediaItems.length * cardWidth +
        Math.max(0, mediaItems.length - 1) * HOME_CAROUSEL_ITEM_GAP;

      startTransition(() => {
        setShouldRotateCarousel(totalWidth > viewportWidth + 1);
      });
    };

    frameId = window.requestAnimationFrame(measureCarousel);
    const handleResize = () => measureCarousel();
    window.addEventListener("resize", handleResize);

    if (typeof ResizeObserver === "undefined") {
      return () => {
        window.removeEventListener("resize", handleResize);
        window.cancelAnimationFrame(frameId);
      };
    }

    const observer = new ResizeObserver(() => measureCarousel());
    observer.observe(carouselElement);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [mediaItems.length, shouldRotateCarousel]);

  useEffect(() => {
    if (!mediaItems.length) {
      carouselStepRef.current = 0;
      carouselScrollPositionRef.current = 0;
      carouselTargetScrollPositionRef.current = 0;
      carouselCursorRef.current = 0;
      const frameId = window.requestAnimationFrame(() => {
        startTransition(() => {
          setCarouselCursor(0);
        });
      });
      return () => window.cancelAnimationFrame(frameId);
    }

    const initialCursor = shouldRotateCarousel ? mediaItems.length * 5 : 0;
    carouselCursorRef.current = initialCursor;
    carouselTargetScrollPositionRef.current = initialCursor * (carouselStepRef.current || 0);
    const frameId = window.requestAnimationFrame(() => {
      startTransition(() => {
        setCarouselCursor(initialCursor);
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [mediaItems.length, shouldRotateCarousel]);

  useEffect(() => {
    const carouselElement = carouselRef.current;
    if (!carouselElement || !repeatedMediaItems.length) return;

    const firstCard = carouselElement.querySelector('[data-home-carousel-card="true"]');
    if (!firstCard) return;

    const step = firstCard.getBoundingClientRect().width + HOME_CAROUSEL_ITEM_GAP;
    carouselStepRef.current = step;
    carouselScrollPositionRef.current = carouselCursorRef.current * step;
    carouselTargetScrollPositionRef.current = carouselCursorRef.current * step;
    carouselElement.scrollLeft = carouselScrollPositionRef.current;
  }, [repeatedMediaItems.length, shouldRotateCarousel]);

  useEffect(() => {
    const carouselElement = carouselRef.current;
    if (!carouselElement || !shouldRotateCarousel) return undefined;

    const lowerBound = mediaItems.length * 3;
    const upperBound = mediaItems.length * 13;
    const smoothingDivisor = 180;
    let frameId = 0;
    let lastTimestamp = 0;

    const animateCarousel = (timestamp) => {
      if (!lastTimestamp) lastTimestamp = timestamp;
      const delta = timestamp - lastTimestamp;
      lastTimestamp = timestamp;

      const step = carouselStepRef.current;
      if (!step) {
        frameId = window.requestAnimationFrame(animateCarousel);
        return;
      }

      const scrollSpeed = carouselHoverStateRef.current
        ? HOME_CAROUSEL_HOVER_SCROLL_SPEED
        : HOME_CAROUSEL_SCROLL_SPEED;

      carouselTargetScrollPositionRef.current += (scrollSpeed * delta) / 1000;

      let targetCursorValue = carouselTargetScrollPositionRef.current / step;
      if (targetCursorValue <= lowerBound || targetCursorValue >= upperBound) {
        const baseIndex = Math.floor(targetCursorValue);
        const fractionalOffset = targetCursorValue - baseIndex;
        const normalizedCursorValue =
          mediaItems.length * 7 +
          normalizeIndex(baseIndex, mediaItems.length) +
          fractionalOffset;
        const shift = (normalizedCursorValue - targetCursorValue) * step;
        targetCursorValue = normalizedCursorValue;
        carouselTargetScrollPositionRef.current = targetCursorValue * step;
        carouselScrollPositionRef.current += shift;
      }

      const easing = 1 - Math.exp(-delta / smoothingDivisor);
      carouselScrollPositionRef.current +=
        (carouselTargetScrollPositionRef.current - carouselScrollPositionRef.current) * easing;

      const cursorValue = carouselScrollPositionRef.current / step;
      carouselElement.scrollLeft = carouselScrollPositionRef.current;

      const nextCursor = Math.round(cursorValue);
      if (nextCursor !== carouselCursorRef.current) {
        carouselCursorRef.current = nextCursor;
        startTransition(() => {
          setCarouselCursor(nextCursor);
        });
      }

      frameId = window.requestAnimationFrame(animateCarousel);
    };

    frameId = window.requestAnimationFrame(animateCarousel);
    return () => window.cancelAnimationFrame(frameId);
  }, [mediaItems.length, shouldRotateCarousel]);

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

  useEffect(() => {
    if (!openedMedia?.video) return undefined;

    const videoElement = openedMediaVideoRef.current;
    if (!videoElement) return undefined;

    const startPlayback = () => {
      const resumeTime = Number.isFinite(openedMedia.resumeTime) ? openedMedia.resumeTime : 0;
      if (resumeTime > 0) {
        const boundedTime = Number.isFinite(videoElement.duration)
          ? Math.min(resumeTime, videoElement.duration)
          : resumeTime;

        try {
          videoElement.currentTime = boundedTime;
        } catch {
          // Ignore seek errors while metadata is still settling.
        }
      }

      videoElement.muted = false;
      const playPromise = videoElement.play();
      if (typeof playPromise?.catch === "function") {
        playPromise.catch(() => {});
      }
    };

    if (videoElement.readyState >= 1) {
      startPlayback();
      return undefined;
    }

    videoElement.addEventListener("loadedmetadata", startPlayback, { once: true });
    return () => {
      videoElement.removeEventListener("loadedmetadata", startPlayback);
      videoElement.pause();
    };
  }, [openedMedia]);

  const resetCarouselVideo = useCallback((videoElement) => {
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

  const setActiveCarouselVideo = useCallback((nextKey) => {
    const previousKey = activeCarouselVideoKeyRef.current;
    if (previousKey === nextKey) return;

    if (previousKey !== null) {
      resetCarouselVideo(carouselVideoRefs.current.get(previousKey));
    }

    activeCarouselVideoKeyRef.current = nextKey;
    if (nextKey === null) return;

    const nextVideo = carouselVideoRefs.current.get(nextKey);
    if (!nextVideo) return;

    const previewSrc = getCarouselPreviewSrc(nextVideo.dataset.previewSrc);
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
  }, [resetCarouselVideo]);

  const handleOpenMedia = useCallback((item, virtualIndex) => {
    if (!item?.video && !item?.rasm) return;

    let resumeTime = 0;
    if (item?.video) {
      const previewVideo = carouselVideoRefs.current.get(virtualIndex);
      resumeTime = Number.isFinite(previewVideo?.currentTime) ? previewVideo.currentTime : 0;
    }

    carouselHoverStateRef.current = false;
    setActiveCarouselVideo(null);
    setOpenedMedia({ ...item, resumeTime });
  }, [setActiveCarouselVideo]);

  const handleCarouselMediaEnter = useCallback(
    (virtualIndex, isVideo) => {
      setActiveCarouselVideo(isVideo ? virtualIndex : null);
    },
    [setActiveCarouselVideo],
  );

  const handleCarouselWheel = useCallback(
    (event) => {
      if (!shouldRotateCarousel) return;
      event.preventDefault();
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 4) return;
      if (carouselStepRef.current) {
        carouselTargetScrollPositionRef.current +=
          (delta > 0 ? 1 : -1) * carouselStepRef.current;
      }
    },
    [shouldRotateCarousel],
  );

  const handleCarouselMouseEnter = useCallback(() => {
    carouselHoverStateRef.current = true;
  }, []);

  const handleCarouselMouseLeave = useCallback(() => {
    carouselHoverStateRef.current = false;
    setActiveCarouselVideo(null);
  }, [setActiveCarouselVideo]);

  const handleCloseOpenedMedia = useCallback(() => {
    setOpenedMedia(null);
  }, []);

  useEffect(() => {
    const videoRefs = carouselVideoRefs.current;
    return () => {
      carouselHoverStateRef.current = false;
      videoRefs.forEach((videoElement) => resetCarouselVideo(videoElement));
      activeCarouselVideoKeyRef.current = null;
    };
  }, [resetCarouselVideo]);

  return (
    <div className="min-h-screen overflow-hidden bg-transparent transition-colors duration-500 animate-[float_1s_ease-in-out_1_forwards]">
      <img
        src="/iivak.png"
        alt="IIV Akademiyasi"
        className="absolute right-[25px] top-[80px] hidden h-[100px] w-auto select-none lg:block"
      />

      <section className="relative overflow-hidden pb-14 pt-10">
        <div className="app-shell app-shell-gutter">
          <div className="relative py-6 sm:py-8 lg:py-10 xl:py-12">
            <div className="relative z-10 flex min-h-[320px] flex-col items-center gap-8 lg:flex-row lg:items-center">
              <div className="w-full max-w-[700px] flex-1 text-center lg:text-left">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/88 px-3 py-1.5 text-[10px] font-semibold text-[#2455aa] shadow-[0_14px_30px_rgba(37,99,235,0.08)] backdrop-blur-md dark:border-white/12 dark:bg-white/8 dark:text-slate-100">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-blue-500"></span>
                  O'ZBEKISTON RESPUBLIKASI IIV AKADEMIYASI
                </div>

                <h1 className="mb-4 max-w-[640px] text-[2.6rem] font-semibold leading-[1.05] text-[#163f8f] dark:text-white md:text-[3.35rem] xl:text-[4.15rem]">
                  Kursantlar uchun <br />
                  online ta'lim
                  portali
                </h1>

                <p className="mb-7 max-w-[680px] text-[15px] font-medium leading-[1.7] text-slate-700 dark:text-white/84 md:text-[16px] xl:text-[17px]">
                  Akademiyada o'rgatiladigan barcha yo'nalishdagi fanlar bo'yicha chuqur bilim
                  oling. Kurslarni muvaffaqiyatli tamomlang va sertifikatiga ega bo'ling.
                </p>

                <div className="flex flex-col gap-4 sm:flex-row">
                  <button
                    onClick={() => navigate("/categories")}
                    className="rounded-lg bg-[#1d4fa3] px-8 py-2 text-base font-medium text-white transition-all duration-300 hover:bg-[#18458f] hover:shadow-2xl active:scale-95"
                  >
                    O'quv darslariga o'tish
                  </button>
                  <button className="rounded-lg border border-blue-200/80 bg-white/85 px-8 py-2 text-base font-medium text-[#1d4fa3] transition-all backdrop-blur-md hover:bg-blue-50 dark:border-white/16 dark:bg-white/10 dark:text-white dark:hover:bg-white/12">
                    Yo'riqnoma
                  </button>
                </div>
              </div>

              <div className="relative hidden flex-1 justify-center lg:flex" />
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-100 bg-slate-50/90 py-5 dark:border-slate-800 dark:bg-slate-900/40">
        <HomeMediaCarousel
          carouselRef={carouselRef}
          carouselVideoRefs={carouselVideoRefs}
          handleCarouselMediaEnter={handleCarouselMediaEnter}
          handleCarouselWheel={handleCarouselWheel}
          highlightedActualIndex={highlightedActualIndex}
          mediaItems={mediaItems}
          mediaQuery={mediaQuery}
          onMouseEnter={handleCarouselMouseEnter}
          onMouseLeave={handleCarouselMouseLeave}
          onOpenMedia={handleOpenMedia}
          repeatedMediaItems={repeatedMediaItems}
          shouldRotateCarousel={shouldRotateCarousel}
        />
      </section>

      <footer className="border-t border-slate-100 py-2 text-center dark:border-slate-800">
        <p className="text-[10px] font-medium text-slate-500">
          IIV Akademiyasi Axborot Texnologiyalari Markazi (C) 2026
        </p>
      </footer>

      {openedMedia ? (
        <Suspense fallback={null}>
          <MediaPreviewModal
            media={openedMedia}
            onClose={handleCloseOpenedMedia}
            videoRef={openedMedia?.video ? openedMediaVideoRef : null}
          />
        </Suspense>
      ) : null}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes float {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
      `,
        }}
      />
    </div>
  );
}

export default HomePage;
