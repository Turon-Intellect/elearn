import { memo } from "react";
import { PhotoIcon, PlayIcon } from "@heroicons/react/24/outline";

function LoginMediaSidebar({
  handleOpenMedia,
  handleSidebarMediaEnter,
  handleSidebarWheel,
  onMouseEnter,
  onMouseLeave,
  repeatedSidebarItems,
  setActiveSidebarVideo,
  shouldRotateSidebar,
  sidebarCursor,
  sidebarItems,
  sidebarQuery,
  sidebarRef,
  sidebarVideoRefs,
  sidebarItemHeight,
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

  return (
    <aside className="absolute left-0 top-0 z-20 hidden h-full w-[clamp(240px,20vw,320px)] lg:block">
      <div className="h-full border-r border-slate-200/90 bg-slate-100/92 p-4 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.3)] backdrop-blur-sm dark:border-white/10 dark:bg-zinc-950/72">
        <div className="mb-4 border-b border-slate-300/75 pb-3 dark:border-white/10">
          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Media panel
          </p>
        </div>

        <div className="relative h-[calc(100%-3.25rem)] overflow-hidden rounded-[1.4rem] bg-white/70 dark:bg-black/20">
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-14 bg-linear-to-b from-slate-100 via-slate-100/90 to-transparent transition-opacity dark:from-zinc-950 dark:via-zinc-950/90 ${
              shouldRotateSidebar ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-linear-to-t from-slate-100 via-slate-100/90 to-transparent transition-opacity dark:from-zinc-950 dark:via-zinc-950/90 ${
              shouldRotateSidebar ? "opacity-100" : "opacity-0"
            }`}
          />

          {sidebarQuery.isPending ? (
            <div className="space-y-3 p-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={`sidebar-skeleton-${index}`}
                  className="animate-pulse rounded-[1.2rem] bg-slate-200 dark:bg-slate-800"
                  style={{ height: `${sidebarItemHeight}px` }}
                />
              ))}
            </div>
          ) : sidebarItems.length ? (
            <div
              ref={sidebarRef}
              onWheel={handleSidebarWheel}
              onMouseEnter={onMouseEnter}
              onMouseLeave={onMouseLeave}
              className="h-full overflow-y-hidden px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div className="space-y-3">
                {repeatedSidebarItems.map(({ item, virtualIndex, actualIndex }) => {
                  const isVideo = Boolean(item?.video);
                  const isImage = Boolean(item?.rasm) && !isVideo;
                  const isActive = shouldRotateSidebar
                    ? virtualIndex === sidebarCursor
                    : actualIndex === 0;

                  return (
                    <button
                      key={`${virtualIndex}-${item?.id ?? actualIndex}`}
                      type="button"
                      onClick={() => handleOpenMedia(item)}
                      onMouseEnter={() => handleSidebarMediaEnter(virtualIndex, isVideo)}
                      onFocus={() => handleSidebarMediaEnter(virtualIndex, isVideo)}
                      onBlur={() => setActiveSidebarVideo(null)}
                      className={`group relative block w-full overflow-hidden rounded-[1.2rem] border text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_38px_-24px_rgba(15,23,42,0.58)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                        isActive
                          ? "border-amber-400/70 shadow-[0_14px_30px_-20px_rgba(245,158,11,0.85)]"
                          : "border-slate-200/90 dark:border-white/10"
                      }`}
                      style={{ height: `${sidebarItemHeight}px` }}
                    >
                      {isVideo ? (
                        <div className="relative h-full w-full overflow-hidden bg-[#151515]">
                          {item?.rasm ? (
                            <img
                              src={item.rasm}
                              alt={item?.title || "Video"}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] group-focus:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#161a18] via-[#384039] to-[#101010]">
                              <div className="rounded-full border border-white/15 bg-black/25 p-3 text-white/90 backdrop-blur-sm">
                                <PlayIcon className="h-6 w-6" />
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
                                sidebarVideoRefs.current.set(virtualIndex, element);
                              } else {
                                sidebarVideoRefs.current.delete(virtualIndex);
                              }
                            }}
                            className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 ease-out group-hover:scale-[1.03] group-focus:scale-[1.03]"
                          />
                        </div>
                      ) : isImage ? (
                        <img
                          src={item.rasm}
                          alt={item?.title || "Media"}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02] group-focus:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-[#3a2816] via-[#5a3b23] to-[#24160e]">
                          <div className="rounded-full border border-white/15 bg-black/25 p-3 text-white/90 backdrop-blur-sm">
                            <PlayIcon className="h-6 w-6" />
                          </div>
                        </div>
                      )}

                      <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent transition-all duration-300 group-hover:from-black/72 group-hover:via-black/28 group-focus:from-black/72 group-focus:via-black/28" />
                      {isVideo ? (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="translate-y-2 scale-95 rounded-full border border-white/14 bg-black/30 px-3 py-2 text-[10px] font-semibold text-white/92 opacity-0 shadow-[0_14px_34px_-22px_rgba(0,0,0,0.95)] backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus:translate-y-0 group-focus:scale-100 group-focus:opacity-100">
                            <span className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/16 bg-white/10">
                                <PlayIcon className="h-3.5 w-3.5" />
                              </span>
                              Preview
                            </span>
                          </div>
                        </div>
                      ) : null}
                      <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-black/30 px-2 py-1 text-[9px] font-semibold text-white/85">
                          {item?.video ? <PlayIcon className="h-3.5 w-3.5" /> : <PhotoIcon className="h-3.5 w-3.5" />}
                          {item?.video ? "Video" : "Rasm"}
                        </span>
                        <span className="text-[10px] font-semibold text-white/65">
                          {String(actualIndex + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <div className="absolute inset-x-3 bottom-3">
                        <p className="truncate text-sm font-semibold text-white">
                          {item?.title || "Media"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-4 text-center">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Media yo'q
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export default memo(LoginMediaSidebar);
