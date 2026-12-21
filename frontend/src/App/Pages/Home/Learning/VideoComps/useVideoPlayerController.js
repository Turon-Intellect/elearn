import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONTROLS_HIDE_DELAY,
  SEEK_TOLERANCE,
  clamp,
  isVideoCompletedByBackend,
  parseStoredProgress,
} from "./videoPlayerUtils.js";
import { markVideoWatched, reportVideoPlayback } from "./videoPlayerService.js";
import useVideoPlayerShortcuts from "./useVideoPlayerShortcuts.js";
import { ensureApiBase } from "../../../../../services/apiBase.js";
import { getStoredUser } from "../../../../../utils/auth/currentUser.js";
import { apiErrorText } from "../../../../../utils/apiErrors.js";

export default function useVideoPlayerController({
  idCourse,
  refetch,
  selectedVideo,
  playbackState,
}) {
  const videoRef = useRef(null);
  const playerContainerRef = useRef(null);
  const controlsTimeoutRef = useRef(null);
  const maxTimeViewedRef = useRef(0);
  const resumeTimeRef = useRef(0);
  const lastVolumeRef = useRef(1);
  const speedMenuRef = useRef(null);
  const hasBeenMarkedRef = useRef(false);
  const markRequestRef = useRef(null);
  const markSucceededRef = useRef(false);
  const checkpointQueue = useRef(Promise.resolve());
  const [completionError, setCompletionError] = useState("");

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [maxTimeViewed, setMaxTimeViewed] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isCompletionUnlocked, setIsCompletionUnlocked] = useState(false);
  const api = ensureApiBase();
  const selectedVideoId = selectedVideo?.id ?? null;
  const backendCompleted = isVideoCompletedByBackend(selectedVideo) || playbackState?.is_completed === true;
  const trackingRequired = playbackState?.tracking_required === true && !backendCompleted;
  const userId = getStoredUser()?.id || "current";
  const isCompleted = backendCompleted || isCompletionUnlocked;

  const getStorageKey = useCallback(() => {
    if (!idCourse || !selectedVideoId) return null;
    return `video_progress_${userId}_${idCourse}_${selectedVideoId}`;
  }, [idCourse, selectedVideoId, userId]);

  const writeProgress = useCallback(
    ({ maxTime, lastTime, completed = false }) => {
      const storageKey = getStorageKey();
      if (!storageKey) return;
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          maxTime: Number.isFinite(maxTime) && maxTime >= 0 ? maxTime : 0,
          lastTime: Number.isFinite(lastTime) && lastTime >= 0 ? lastTime : 0,
          completed: completed === true,
        }),
      );
    },
    [getStorageKey],
  );

  const updateMaxTimeViewed = useCallback((time) => {
    maxTimeViewedRef.current = time;
    setMaxTimeViewed(time);
  }, []);

  const reportProgress = useCallback((ended = false) => {
    const video = videoRef.current;
    if (!trackingRequired || !video || !selectedVideoId) return Promise.resolve(null);
    const checkpoint = { position_seconds: Number.isFinite(video.currentTime) ? video.currentTime : 0,
      is_playing: !video.paused && !video.ended, ended };
    checkpointQueue.current = checkpointQueue.current.catch(() => {}).then(async () => {
      try {
        const result = await reportVideoPlayback(api, selectedVideoId, checkpoint);
        setCompletionError("");
        return result;
      } catch (failure) {
        const state = failure.response?.data;
        if (failure.response?.status === 409 && Number.isFinite(state?.max_position_seconds)) {
          video.pause(); video.currentTime = state.max_position_seconds;
          updateMaxTimeViewed(state.max_position_seconds); setCurrentTime(state.max_position_seconds);
        }
        setCompletionError(apiErrorText(failure));
        throw failure;
      }
    });
    return checkpointQueue.current;
  }, [api, selectedVideoId, trackingRequired, updateMaxTimeViewed]);

  useEffect(() => {
    if (!trackingRequired || isCompleted) return undefined;
    const timer = setInterval(() => {
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) void reportProgress().catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [trackingRequired, isCompleted, reportProgress]);

  const clearControlsTimer = useCallback(() => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = null;
    }
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    clearControlsTimer();
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, CONTROLS_HIDE_DELAY);
    }
  }, [clearControlsTimer, isPlaying]);

  const togglePlay = useCallback(
    (event) => {
      event?.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            setIsPlaying(false);
            revealControls();
          });
        }
        return;
      }

      video.pause();
      revealControls();
    },
    [revealControls],
  );

  const setVolumeLevel = useCallback((nextVolume) => {
    const video = videoRef.current;
    const safeVolume = clamp(nextVolume, 0, 1);
    const shouldMute = safeVolume === 0;
    if (video) {
      video.volume = safeVolume;
      video.muted = shouldMute;
    }
    setVolume(safeVolume);
    setIsMuted(shouldMute);
    if (safeVolume > 0) {
      lastVolumeRef.current = safeVolume;
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted || volume === 0) {
      setVolumeLevel(lastVolumeRef.current || 1);
      return;
    }
    setVolumeLevel(0);
  }, [isMuted, setVolumeLevel, volume]);

  const toggleFullscreen = useCallback(() => {
    const element = playerContainerRef.current;
    if (!element) return;
    if (!document.fullscreenElement) {
      element.requestFullscreen?.();
      return;
    }
    document.exitFullscreen?.();
  }, []);

  const setPlaybackSpeed = useCallback((speed) => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = speed;
    }
    setPlaybackRate(speed);
    setShowSpeedMenu(false);
  }, []);

  const getAllowedSeekTime = useCallback(
    (targetTime) => {
      const video = videoRef.current;
      if (!Number.isFinite(targetTime)) return 0;

      const mediaDuration = Number.isFinite(video?.duration) ? video.duration : 0;
      const boundedTarget =
        mediaDuration > 0 ? clamp(targetTime, 0, mediaDuration) : Math.max(targetTime, 0);

      if (isCompleted) return boundedTarget;

      const maxAllowed = maxTimeViewedRef.current + SEEK_TOLERANCE;
      return boundedTarget <= maxAllowed ? boundedTarget : maxTimeViewedRef.current;
    },
    [isCompleted],
  );

  const applySeek = useCallback(
    (targetTime) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(targetTime)) return;
      const allowedTime = getAllowedSeekTime(targetTime);
      video.currentTime = allowedTime;
      setCurrentTime(allowedTime);
      writeProgress({
        maxTime: isCompleted
          ? Math.max(maxTimeViewedRef.current, allowedTime)
          : maxTimeViewedRef.current,
        lastTime: allowedTime,
        completed: isCompleted,
      });
    },
    [getAllowedSeekTime, isCompleted, writeProgress],
  );

  const seekBy = useCallback(
    (deltaSeconds) => {
      const video = videoRef.current;
      if (!video) return;
      applySeek(video.currentTime + deltaSeconds);
    },
    [applySeek],
  );

  const enforceForwardLimit = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const allowedTime = getAllowedSeekTime(video.currentTime);
    if (Math.abs(video.currentTime - allowedTime) > 0.01) {
      video.currentTime = allowedTime;
      setCurrentTime(allowedTime);
    }
  }, [getAllowedSeekTime]);

  const markVideoAsWatched = useCallback(async () => {
    if (!selectedVideoId) return false;
    if (markRequestRef.current) return markRequestRef.current;
    if (hasBeenMarkedRef.current) return markSucceededRef.current;
    hasBeenMarkedRef.current = true;
    markRequestRef.current = markVideoWatched({
      api,
      onSettled: () => {
        refetch?.();
      },
      selectedVideoId,
    })
      .then((didMark) => {
        if (!didMark) {
          hasBeenMarkedRef.current = false;
          markSucceededRef.current = false;
          return false;
        }

        markSucceededRef.current = true;
        return true;
      })
      .finally(() => {
        markRequestRef.current = null;
      });

    return markRequestRef.current;
  }, [api, refetch, selectedVideoId]);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const time = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    setCurrentTime(time);

    if (isCompleted) {
      writeProgress({
        maxTime: Math.max(maxTimeViewedRef.current, duration, time),
        lastTime: time,
        completed: true,
      });
      return;
    }

    const canAdvanceMax = time + SEEK_TOLERANCE >= maxTimeViewedRef.current;
    if (canAdvanceMax) {
      const nextMaxTime = Math.max(maxTimeViewedRef.current, time);
      if (nextMaxTime > maxTimeViewedRef.current) {
        updateMaxTimeViewed(nextMaxTime);
      }

      writeProgress({ maxTime: nextMaxTime, lastTime: time, completed: false });
      return;
    }

    writeProgress({ maxTime: maxTimeViewedRef.current, lastTime: time, completed: false });
  }, [duration, isCompleted, updateMaxTimeViewed, writeProgress]);

  const handleVideoLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const mediaDuration = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(mediaDuration);
    video.playbackRate = playbackRate;
    video.volume = volume;
    video.muted = isMuted;

    const restoredMax =
      mediaDuration > 0
        ? clamp(maxTimeViewedRef.current, 0, mediaDuration)
        : maxTimeViewedRef.current;
    const restoredTime =
      mediaDuration > 0
        ? clamp(resumeTimeRef.current || restoredMax, 0, mediaDuration)
        : resumeTimeRef.current || restoredMax;

    if (restoredTime > 0) {
      video.currentTime = restoredTime;
      setCurrentTime(restoredTime);
    } else {
      setCurrentTime(0);
    }

    if (isCompleted && mediaDuration > 0) {
      updateMaxTimeViewed(mediaDuration);
      writeProgress({ maxTime: mediaDuration, lastTime: restoredTime, completed: true });
      return;
    }

    const normalizedMax = Math.max(restoredMax, restoredTime);
    updateMaxTimeViewed(normalizedMax);
    writeProgress({ maxTime: normalizedMax, lastTime: restoredTime, completed: false });
  }, [isCompleted, isMuted, playbackRate, updateMaxTimeViewed, volume, writeProgress]);

  const handleVideoEnded = useCallback(async () => {
    setIsPlaying(false);
    setShowControls(true);
    clearControlsTimer();

    const video = videoRef.current;
    if (video && !video.ended) { await reportProgress().catch(() => {}); return; }
    const endedDuration = video && Number.isFinite(video.duration) ? video.duration : duration;
    updateMaxTimeViewed(endedDuration);

    if (backendCompleted || markSucceededRef.current) {
      setIsCompletionUnlocked(true);
      writeProgress({ maxTime: endedDuration, lastTime: endedDuration, completed: true });
      return;
    }

    setIsCompletionUnlocked(false);
    writeProgress({ maxTime: endedDuration, lastTime: endedDuration, completed: false });

    let didMark = false;
    try { await reportProgress(true); didMark = await markVideoAsWatched(); }
    catch { return; }
    if (didMark) {
      setCompletionError("");
      setIsCompletionUnlocked(true);
      writeProgress({ maxTime: endedDuration, lastTime: endedDuration, completed: true });
    } else setCompletionError("Video tugallanganini saqlab bo‘lmadi. Ulanishni tekshirib, qayta saqlang.");
  }, [
    backendCompleted,
    clearControlsTimer,
    duration,
    markVideoAsWatched,
    reportProgress,
    updateMaxTimeViewed,
    writeProgress,
  ]);

  useEffect(() => {
    if (!showSpeedMenu) return undefined;

    const handleClickOutside = (event) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(event.target)) {
        setShowSpeedMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showSpeedMenu]);

  useEffect(() => {
    hasBeenMarkedRef.current = false;
    markRequestRef.current = null;
    markSucceededRef.current = false;
    setIsPlaying(false);
    setShowControls(true);
    setShowSpeedMenu(false);
    setDuration(0);

    if (!selectedVideoId) {
      setCurrentTime(0);
      setMaxTimeViewed(0);
      setIsCompletionUnlocked(false);
      maxTimeViewedRef.current = 0;
      resumeTimeRef.current = 0;
      return;
    }

    const stored = parseStoredProgress(localStorage.getItem(getStorageKey()));
    const safeMax = trackingRequired ? playbackState.max_position_seconds || 0 : playbackState == null ? 0 : stored.maxTime > 0 ? stored.maxTime : 0;
    const safeLast = trackingRequired ? Math.min(playbackState.position_seconds || 0, safeMax) : playbackState == null ? 0 : stored.lastTime > 0 ? stored.lastTime : safeMax;

    setIsCompletionUnlocked(stored.completed === true && backendCompleted);
    maxTimeViewedRef.current = safeMax;
    setMaxTimeViewed(safeMax);
    resumeTimeRef.current = safeLast;
    setCurrentTime(safeLast);
  }, [backendCompleted, getStorageKey, selectedVideoId, playbackState, trackingRequired]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => () => clearControlsTimer(), [clearControlsTimer]);

  useVideoPlayerShortcuts({
    isCompleted,
    seekBy,
    toggleFullscreen,
    toggleMute,
    togglePlay,
  });

  const viewedPercent = duration > 0 ? (Math.min(maxTimeViewed, duration) / duration) * 100 : 0;
  const currentPercent = duration > 0 ? (Math.min(currentTime, duration) / duration) * 100 : 0;
  const seekMax = duration > 0 ? duration : Math.max(currentTime, maxTimeViewed);

  return {
    applySeek,
    clearControlsTimer,
    completionError,
    currentPercent,
    currentTime,
    duration,
    handleMouseLeave: () => {
      if (isPlaying) setShowControls(false);
    },
    handleMouseMove: revealControls,
    handleSeeking: enforceForwardLimit,
    handleTimeUpdate,
    handleVideoEnded,
    handleVideoLoadedMetadata,
    handleVideoRateChange: () => {
      if (videoRef.current) {
        videoRef.current.playbackRate = clamp(videoRef.current.playbackRate, 0.5, 2);
        setPlaybackRate(videoRef.current.playbackRate);
      }
    },
    handleVideoPause: () => {
      setIsPlaying(false);
      setShowControls(true);
      clearControlsTimer();
      if (!videoRef.current?.ended) void reportProgress().catch(() => {});
    },
    handleVideoPlay: () => {
      setIsPlaying(true);
      revealControls();
      void reportProgress().catch(() => {});
    },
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
  };
}
