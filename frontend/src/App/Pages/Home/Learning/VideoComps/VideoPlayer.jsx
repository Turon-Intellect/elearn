import React, { useState } from "react";

import VideoPlayerOverlay from "./VideoPlayerOverlay.jsx";
import useVideoPlayerController from "./useVideoPlayerController.js";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { ensureApiBase } from "../../../../../services/apiBase.js";
import { getStoredAccessToken } from "../../../../../services/Users.service.js";
import { playbackErrorMessage, resolveVideoSource } from "../../../../../utils/videoPlayback.js";
import { getStoredUser } from "../../../../../utils/auth/currentUser.js";

const VideoPlayer = ({ selectedVideo, idCourse, refetch, attached = false }) => {
  const [failure, setFailure] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const source = resolveVideoSource(selectedVideo?.video_file, ensureApiBase());
  const currentFailure = failure?.source === source ? failure : null;
  const playbackSession = useQuery({
    queryKey: ["video-playback-session", getStoredUser()?.id, selectedVideo?.id, source],
    enabled: Boolean(source && selectedVideo?.id),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      // Validate access and restore the media cookie before the native video
      // element requests data. This also works with cached lesson metadata.
      await axios.get(`${ensureApiBase()}/api/videos/${selectedVideo.id}/stream/`, {
        headers: { Authorization: `Bearer ${getStoredAccessToken()}`, Range: "bytes=0-0" }, responseType: "blob",
      });
      return (await axios.get(`${ensureApiBase()}/api/videos/${selectedVideo.id}/playback/`, {
        headers: { Authorization: `Bearer ${getStoredAccessToken()}` },
      })).data;
    },
  });
  const preparing = Boolean(source) && playbackSession.isPending;
  const sessionFailure = playbackSession.isError ? (playbackSession.error.response?.status === 403 ? "Bu darsga kirish ruxsati yo‘q." : playbackSession.error.response?.status === 404 ? "Video fayli serverda topilmadi." : "Video uchun sessiya tayyorlanmadi. Qayta urinib ko‘ring.") : null;
  const unavailable = !source || preparing || Boolean(currentFailure) || Boolean(sessionFailure);
  const {
    applySeek,
    clearControlsTimer,
    completionError,
    currentPercent,
    currentTime,
    duration,
    handleMouseLeave,
    handleMouseMove,
    handleSeeking,
    handleTimeUpdate,
    handleVideoEnded,
    handleVideoLoadedMetadata,
    handleVideoPause,
    handleVideoPlay,
    handleVideoRateChange,
    isCompleted,
    isFullscreen,
    isMuted,
    isPlaying,
    playbackRate,
    playerContainerRef,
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
    videoRef,
    viewedPercent,
    volume,
  } = useVideoPlayerController({
    idCourse,
    refetch,
    selectedVideo,
    playbackState: playbackSession.data,
  });

  const retry = async () => {
    setRetrying(true);
    try {
      // Refresh an expired JWT through the shared HTTP client and restore the
      // HttpOnly cookie before the native player requests another byte range.
      await playbackSession.refetch({ throwOnError: true });
      setFailure(null);
      await refetch?.();
      videoRef.current?.load();
    } catch (error) {
      setFailure({ source, message: error.response?.status === 403 ? "Bu darsga kirish ruxsati yo‘q." : error.response?.status === 404 ? "Video fayli serverda topilmadi." : "Video yuklanmadi. Ulanishni tekshirib, qayta urinib ko‘ring." });
    } finally { setRetrying(false); }
  };

  return (
    <div
      ref={playerContainerRef}
      className={`group relative overflow-hidden bg-black shadow-sm transition-all duration-500 ${
        isFullscreen
          ? "h-screen w-screen"
          : attached
            ? "aspect-video w-full rounded-none"
            : "aspect-video w-full rounded-[1.75rem] border border-[#e5e7eb] dark:border-slate-800"
      }`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onDoubleClick={toggleFullscreen}
    >
      <video
        ref={videoRef}
        key={selectedVideo?.id}
        src={source && playbackSession.isSuccess ? source : undefined}
        preload="metadata"
        playsInline
        className="relative z-10 h-full w-full cursor-pointer object-contain"
        onClick={togglePlay}
        onPlay={handleVideoPlay}
        onPause={handleVideoPause}
        onLoadedMetadata={() => { setFailure(null); handleVideoLoadedMetadata(); }}
        onError={event => { if (source) setFailure({ source, message: playbackErrorMessage(event.currentTarget.error?.code) }); }}
        onTimeUpdate={handleTimeUpdate}
        onSeeking={handleSeeking}
        onRateChange={handleVideoRateChange}
        onEnded={() => {
          void handleVideoEnded();
        }}
      />

      {!unavailable && completionError && <div role="alert" className="absolute inset-x-3 top-3 z-40 rounded-lg bg-amber-950/95 p-3 text-xs text-amber-100"><p>{completionError}</p><button onClick={() => void handleVideoEnded()} className="mt-2 rounded border border-amber-300 px-3 py-1.5">Progressni qayta saqlash</button></div>}

      {unavailable ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-slate-950 p-6 text-center text-white">
          <p className="font-semibold">{!selectedVideo ? "Video tanlang" : preparing ? "Video tayyorlanmoqda…" : currentFailure || sessionFailure ? "Video ijrosida xatolik" : selectedVideo.is_accessible === false ? "Dars hali ochilmagan" : "Video fayli loyiha ichida topilmadi"}</p>
          {selectedVideo && !preparing && <p className="max-w-md text-sm text-slate-300">{currentFailure?.message || sessionFailure || (selectedVideo.is_accessible === false ? "Avval oldingi dars va test talablarini bajaring." : "Bu darsning nomi bazada bor, lekin video fayli lokal omborga yuklanmagan.")}</p>}
          {source && !preparing && <button type="button" disabled={retrying} onClick={() => void retry()} className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{retrying ? "Tekshirilmoqda…" : "Qayta urinish"}</button>}
          <a href="/intellect/library" className="mt-2 text-sm text-sky-300 underline">Mavjud video va testlarni ochish</a>
        </div>
      ) : <VideoPlayerOverlay
        applySeek={applySeek}
        clearControlsTimer={clearControlsTimer}
        currentPercent={currentPercent}
        currentTime={currentTime}
        duration={duration}
        isCompleted={isCompleted}
        isFullscreen={isFullscreen}
        isMuted={isMuted}
        isPlaying={isPlaying}
        playbackRate={playbackRate}
        seekMax={seekMax}
        setPlaybackSpeed={setPlaybackSpeed}
        setShowSpeedMenu={setShowSpeedMenu}
        setVolumeLevel={setVolumeLevel}
        showControls={showControls}
        showSpeedMenu={showSpeedMenu}
        speedMenuRef={speedMenuRef}
        toggleFullscreen={toggleFullscreen}
        toggleMute={toggleMute}
        togglePlay={togglePlay}
        viewedPercent={viewedPercent}
        volume={volume}
      />}
    </div>
  );
};

export default VideoPlayer;
