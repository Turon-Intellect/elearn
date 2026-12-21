import { memo } from "react";
import { PhotoIcon, PlayIcon } from "@heroicons/react/24/outline";

function HomeMediaCarousel({
  carouselRef,
  carouselVideoRefs,
  handleCarouselMediaEnter,
  handleCarouselWheel,
  highlightedActualIndex,
  mediaItems,
  mediaQuery,
  onMouseEnter,
  onMouseLeave,
  onOpenMedia,
  repeatedMediaItems,
  shouldRotateCarousel,
}) {
  const handlePreviewTimeUpdate = (event) => {
    const videoElement = event.currentTarget;
    if (videoElement.currentTime >= 5) {
      try {
        videoElement.currentTime = 0;
      } catch {
        // Ignore preview loop seek errors.
      }
    }
  };

  const showPreviewVideo = (event) => {
    const videoElement = event.currentTarget;
    if (!videoElement.getAttribute("src")) return;
    videoElement.classList.remove("opacity-0");
    videoElement.classList.add("opacity-100");
  };

  const hidePreviewVideo = (event) => {
    const videoElement = event.currentTarget;
    videoElement.classList.remove("opacity-100");
    videoElement.classList.add("opacity-0");
  };

  if (mediaQuery.isPending) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={`home-carousel-skeleton-${index}`}
              className="h-56 animate-pulse rounded-[1.6rem] bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!mediaItems?.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="rounded-[2.25rem] border border-dashed border-slate-300 bg-white/70 px-6 py-20 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900/40">
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            Media topilmadi
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-16 bg-linear-to-r from-slate-50/95 to-transparent dark:from-slate-900/95 lg:block" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-16 bg-linear-to-l from-slate-50/95 to-transparent dark:from-slate-900/95 lg:block" />

      <div
        ref={carouselRef}
        onWheel={handleCarouselWheel}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className="w-full overflow-x-hidden px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6 lg:px-8"
      >
        <div className="flex gap-4 py-2">
          {repeatedMediaItems.map(({ item, virtualIndex, actualIndex }) => {
            const isVideo = Boolean(item?.video);
            const isImage = Boolean(item?.rasm) && !isVideo;
            const isHighlighted = shouldRotateCarousel
              ? actualIndex === highlightedActualIndex
              : actualIndex === 0;

            return (
              <button
                key={`${virtualIndex}-${item?.id ?? actualIndex}`}
                data-home-carousel-card="true"
                type="button"
                onClick={() => onOpenMedia(item, virtualIndex)}
                onMouseEnter={() => handleCarouselMediaEnter(virtualIndex, isVideo)}
                onFocus={() => handleCarouselMediaEnter(virtualIndex, isVideo)}
                onBlur={() => onMouseLeave()}
                className={`group relative h-56 shrink-0 overflow-hidden rounded-lg border text-left transition-all duration-300 sm:h-60 lg:h-64 ${
                  isHighlighted
                    ? "border-amber-400/70 shadow-[0_18px_40px_-24px_rgba(245,158,11,0.8)]"
                    : "border-slate-200/80 shadow-[0_18px_35px_-28px_rgba(15,23,42,0.35)] dark:border-slate-800"
                } w-[calc((100%-1rem)/2)] sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] xl:w-[calc((100%-4rem)/5)]`}
              >
                {isVideo ? (
                  <div className="relative h-full w-full overflow-hidden bg-[#151515]">
                    {item?.rasm ? (
                      <img
                        src={item.rasm}
                        alt={item?.title || "Video"}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#161a18] via-[#384039] to-[#101010]">
                        <div className="rounded-full border border-white/15 bg-black/25 p-4 text-white/90 backdrop-blur-sm">
                          <PlayIcon className="h-7 w-7" />
                        </div>
                      </div>
                    )}
                    <video
                      data-preview-src={item.video}
                      muted
                      loop
                      playsInline
                      preload="none"
                      disablePictureInPicture
                      onLoadedData={showPreviewVideo}
                      onPlaying={showPreviewVideo}
                      onError={hidePreviewVideo}
                      onTimeUpdate={handlePreviewTimeUpdate}
                      ref={(element) => {
                        if (element) {
                          carouselVideoRefs.current.set(virtualIndex, element);
                        } else {
                          carouselVideoRefs.current.delete(virtualIndex);
                        }
                      }}
                      className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                ) : isImage ? (
                  <img
                    src={item.rasm}
                    alt={item?.title || "Media"}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#2a1f16] via-[#5b3c24] to-[#18120d]">
                    <div className="rounded-full border border-white/15 bg-black/25 p-4 text-white/90 backdrop-blur-sm">
                      <PlayIcon className="h-7 w-7" />
                    </div>
                  </div>
                )}

                <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/25 to-transparent" />
                {isVideo ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="translate-y-2 scale-95 rounded-full border border-white/14 bg-black/30 px-3 py-2 text-[10px] font-medium text-white/92 opacity-0 shadow-[0_14px_34px_-22px_rgba(0,0,0,0.95)] backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus:translate-y-0 group-focus:scale-100 group-focus:opacity-100">
                      <span className="inline-flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/16 bg-white/10">
                          <PlayIcon className="h-3.5 w-3.5" />
                        </span>
                        Preview
                      </span>
                    </div>
                  </div>
                ) : null}
                <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-black/35 px-2.5 py-1 text-[9px] font-medium text-white/90">
                    {isVideo ? <PlayIcon className="h-3.5 w-3.5" /> : <PhotoIcon className="h-3.5 w-3.5" />}
                    {isVideo ? "Video" : "Rasm"}
                  </span>
                  <span className="text-[10px] font-medium text-white/75">
                    {String(actualIndex + 1).padStart(2, "0")}
                  </span>
                </div>

                <div className="absolute inset-x-4 bottom-4">
                  <h4 className="truncate text-[18px] font-semibold leading-tight text-white">
                    {item?.title || "Media"}
                  </h4>
                  <p className="mt-2 text-[13px] font-normal leading-5 text-white/78">
                    {isVideo
                      ? "Hover preview, click qilganda ovoz bilan davom etadi."
                      : "Media ustiga bosib kattaroq oynada oching."}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default memo(HomeMediaCarousel);
