// @ts-check

import { useEffect, useMemo, useState } from "react";
import { clamp, toNumber } from "../utils/liveQuizFormatters.js";

const resolveRemainingSeconds = ({
  durationSeconds,
  startedAt,
  endsAt,
}) => {
  const safeDuration = Math.max(0, toNumber(durationSeconds));
  const now = Date.now();

  if (endsAt) {
    const diffMs = new Date(endsAt).getTime() - now;
    return clamp(Math.ceil(diffMs / 1000), 0, safeDuration || 9999);
  }

  if (startedAt) {
    const elapsedMs = now - new Date(startedAt).getTime();
    const elapsedSeconds = Math.floor(elapsedMs / 1000);
    return clamp(safeDuration - elapsedSeconds, 0, safeDuration);
  }

  return safeDuration;
};

export const useLiveQuizCountdown = ({
  resetKey,
  durationSeconds,
  startedAt,
  endsAt,
  active,
}) => {
  const totalSeconds = Math.max(0, toNumber(durationSeconds));
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    resolveRemainingSeconds({
      durationSeconds: totalSeconds,
      startedAt,
      endsAt,
    }),
  );

  useEffect(() => {
    setRemainingSeconds(
      resolveRemainingSeconds({
        durationSeconds: totalSeconds,
        startedAt,
        endsAt,
      }),
    );
  }, [endsAt, resetKey, startedAt, totalSeconds]);

  useEffect(() => {
    if (!active || totalSeconds <= 0) return undefined;

    const timer = window.setInterval(() => {
      setRemainingSeconds((previousValue) => {
        if (startedAt || endsAt) {
          return resolveRemainingSeconds({
            durationSeconds: totalSeconds,
            startedAt,
            endsAt,
          });
        }

        return Math.max(previousValue - 1, 0);
      });
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [active, endsAt, startedAt, totalSeconds]);

  const progressPercent = useMemo(() => {
    if (totalSeconds <= 0) return 0;
    return clamp((remainingSeconds / totalSeconds) * 100, 0, 100);
  }, [remainingSeconds, totalSeconds]);

  return {
    remainingSeconds,
    totalSeconds,
    progressPercent,
  };
};
