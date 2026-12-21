export const SEEK_TOLERANCE = 0.35;
export const CONTROLS_HIDE_DELAY = 2500;
export const SPEED_OPTIONS = [1, 1.25, 1.5, 1.75, 2];

export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const parseStoredProgress = (rawValue) => {
  if (!rawValue) return { maxTime: 0, lastTime: 0, completed: false };

  try {
    const parsed = JSON.parse(rawValue);

    if (typeof parsed === "number") {
      const safeNumber = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      return { maxTime: safeNumber, lastTime: safeNumber, completed: false };
    }

    if (typeof parsed === "string") {
      const safeNumber = Number.parseFloat(parsed);
      if (Number.isFinite(safeNumber) && safeNumber >= 0) {
        return { maxTime: safeNumber, lastTime: safeNumber, completed: false };
      }
    }

    if (parsed && typeof parsed === "object") {
      const maxTime = Number.isFinite(parsed.maxTime) && parsed.maxTime >= 0 ? parsed.maxTime : 0;
      const lastTime = Number.isFinite(parsed.lastTime) && parsed.lastTime >= 0 ? parsed.lastTime : maxTime;
      return { maxTime, lastTime, completed: parsed.completed === true };
    }
  } catch {
    const legacyValue = Number.parseFloat(rawValue);
    if (Number.isFinite(legacyValue) && legacyValue >= 0) {
      return { maxTime: legacyValue, lastTime: legacyValue, completed: false };
    }
  }

  return { maxTime: 0, lastTime: 0, completed: false };
};

export const isVideoCompletedByBackend = (video) =>
  Boolean(
    video?.user_progress?.is_completed ||
      video?.user_progress?.completed_at ||
      video?.is_completed ||
      video?.completed_at,
  );

export const formatTime = (time) => {
  if (!Number.isFinite(time) || time < 0) return "0:00";

  const min = Math.floor(time / 60);
  const sec = Math.floor(time % 60);
  return `${min}:${sec < 10 ? "0" : ""}${sec}`;
};
