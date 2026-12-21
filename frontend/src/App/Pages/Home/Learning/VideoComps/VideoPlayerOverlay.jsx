import { SPEED_OPTIONS, formatTime } from "./videoPlayerUtils.js";

export default function VideoPlayerOverlay({
  applySeek,
  clearControlsTimer: _clearControlsTimer,
  currentPercent,
  currentTime,
  duration,
  isCompleted,
  isFullscreen: _isFullscreen,
  isMuted,
  isPlaying,
  playbackRate,
  seekMax,
  setPlaybackSpeed,
  setShowSpeedMenu,
  setVolumeLevel,
  showControls,
  showSpeedMenu,
  speedMenuRef,
  toggleFullscreen,
  toggleMute,
  togglePlay,
  viewedPercent,
  volume,
}) {
  return (
    <>
      <div
        className={`absolute inset-0 z-20 flex items-center justify-center transition-all duration-300 ${
          !isPlaying || showControls ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <button
          type="button"
          onClick={togglePlay}
          className={`flex items-center justify-center rounded-full border border-white/20 text-white shadow-2xl backdrop-blur-md transition-all duration-300 active:scale-[0.98] ${
            isPlaying
              ? "h-16 w-16 bg-black/40 sm:h-[4.5rem] sm:w-[4.5rem]"
              : "h-20 w-20 bg-sky-500/90 sm:h-24 sm:w-24"
          }`}
        >
          {isPlaying ? (
            <svg className="h-8 w-8" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          ) : (
            <svg className="ml-0.5 h-9 w-9" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
      </div>

      <div
        className={`pointer-events-none absolute inset-0 z-30 flex flex-col justify-end transition-opacity duration-300 ${
          showControls || !isPlaying ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="absolute inset-0 bg-linear-to-t from-black/90 via-transparent to-black/30" />

        <div className="pointer-events-auto relative space-y-3 p-3 sm:p-4 md:p-6 lg:p-8 xl:p-10">
          <div className="relative flex h-2 items-center">
            <div className="absolute inset-0 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-white/25"
                style={{ width: isCompleted ? "100%" : `${viewedPercent}%` }}
              />
            </div>
            <div
              className="absolute h-full rounded-full bg-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.8)]"
              style={{ width: `${currentPercent}%` }}
            />
            <input
              type="range"
              min="0"
              max={seekMax || 0}
              value={Math.min(currentTime, seekMax || 0)}
              step="0.1"
              onChange={(event) => applySeek(Number.parseFloat(event.target.value))}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </div>

          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex w-full items-center gap-4 sm:w-auto sm:gap-6">
              <button
                type="button"
                onClick={togglePlay}
                className="text-white transition-transform hover:scale-110 active:scale-95"
              >
                {isPlaying ? (
                  <svg className="h-6 w-6 sm:h-7 sm:w-7" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : (
                  <svg className="h-6 w-6 sm:h-7 sm:w-7" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>

              <div ref={speedMenuRef} className="relative">
                {showSpeedMenu ? (
                  <div className="absolute bottom-full left-1/2 mb-3 flex min-w-[84px] -translate-x-1/2 flex-col gap-1 rounded-xl border border-white/10 bg-[#0f0f0f]/95 p-2 shadow-2xl backdrop-blur-xl">
                    {SPEED_OPTIONS.map((speed) => (
                      <button
                        key={speed}
                        type="button"
                        onClick={() => setPlaybackSpeed(speed)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-all ${
                          playbackRate === speed
                            ? "bg-sky-500 text-white"
                            : "text-white/70 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => setShowSpeedMenu((prev) => !prev)}
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  {playbackRate}x
                </button>
              </div>

              <span className="whitespace-nowrap font-mono text-xs text-white/80">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex w-full items-center justify-end gap-4 sm:w-auto sm:gap-6">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="text-white/80 transition-colors hover:text-white"
                >
                  {isMuted || volume === 0 ? (
                    <svg className="h-5 w-5 sm:h-6 sm:w-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5 sm:h-6 sm:w-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
                    </svg>
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(event) => {
                    const nextVolume = Number.parseFloat(event.target.value);
                    setVolumeLevel(Number.isFinite(nextVolume) ? nextVolume : 0);
                  }}
                  className="h-1 w-16 rounded-full bg-white/10 accent-sky-400 sm:w-20"
                />
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="text-white/80 transition-colors hover:text-white"
              >
                <svg
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2.25"
                >
                  <path d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
