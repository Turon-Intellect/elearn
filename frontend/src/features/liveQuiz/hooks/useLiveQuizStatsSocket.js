// @ts-check

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createLiveQuizStatsSocket } from "../services/liveQuizSocket.js";
import { getLiveQuizAccessToken } from "../utils/liveQuizAuth.js";
import { normalizeLiveQuizStats } from "../utils/liveQuizNormalizers.js";

export const LIVE_QUIZ_STATS_QUERY_KEY = ["liveQuizStats"];

export const useLiveQuizStatsSocket = (enabled = true) => {
  const queryClient = useQueryClient();
  const accessToken = getLiveQuizAccessToken();
  const [connectionStatus, setConnectionStatus] = useState("idle");
  const connectionStatusRef = useRef("idle");

  const updateConnectionStatus = useEffectEvent((nextStatus) => {
    connectionStatusRef.current = nextStatus;
    setConnectionStatus((previousStatus) =>
      previousStatus === nextStatus ? previousStatus : nextStatus,
    );
  });

  const applyStats = useEffectEvent((payload) => {
    const normalizedStats = normalizeLiveQuizStats(payload);
    queryClient.setQueryData(LIVE_QUIZ_STATS_QUERY_KEY, normalizedStats);
  });

  const refetchStats = useEffectEvent(async () => {
    await queryClient.refetchQueries({
      queryKey: LIVE_QUIZ_STATS_QUERY_KEY,
      type: "active",
    });
  });

  useEffect(() => {
    if (!enabled || !accessToken) {
      updateConnectionStatus("idle");
      return undefined;
    }

    let socket;

    try {
      socket = createLiveQuizStatsSocket({
        token: accessToken,
        onStatus: (nextStatus) => {
          updateConnectionStatus(nextStatus);

          if (
            nextStatus === "error" ||
            nextStatus === "reconnecting" ||
            nextStatus === "closed"
          ) {
            void refetchStats();
          }
        },
        onError: () => {
          updateConnectionStatus("error");
          void refetchStats();
        },
        onMessage: (message) => {
          if (message.type === "live_quiz.stats") {
            applyStats(message.payload);
            return;
          }

          if (message.payload?.active_sessions !== undefined) {
            applyStats(message.payload);
          }
        },
      });

      socket.connect();
    } catch {
      updateConnectionStatus("error");
    }

    return () => {
      socket?.disconnect();
    };
  }, [accessToken, applyStats, enabled, updateConnectionStatus]);

  useEffect(() => {
    if (!enabled || !accessToken) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      if (connectionStatusRef.current === "connected") return;
      void refetchStats();
    }, 15000);

    return () => {
      window.clearInterval(timer);
    };
  }, [accessToken, enabled, refetchStats]);

  return {
    connectionStatus,
  };
};
