// @ts-check

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import liveQuizApi from "../services/liveQuizApi.js";
import { createLiveQuizSessionSocket } from "../services/liveQuizSocket.js";
import { getLiveQuizAccessToken } from "../utils/liveQuizAuth.js";
import {
  normalizeLiveQuizSession,
} from "../utils/liveQuizNormalizers.js";

const isSessionPayload = (payload) => {
  if (!payload || typeof payload !== "object") return false;

  return Boolean(
    payload.session ||
      payload.code ||
      payload.status ||
      payload.quiz ||
      payload.current_question ||
      payload.currentQuestion ||
      payload.joined_count !== undefined ||
      payload.joinedCount !== undefined ||
      payload.question_summary ||
      payload.questionSummary ||
      Array.isArray(payload.leaderboard) ||
      Array.isArray(payload.participants) ||
      Array.isArray(payload.players),
  );
};

export const useLiveQuizSession = ({
  code,
  enabled = true,
  initialSession = null,
  pollIntervalMs = 2500,
}) => {
  const accessToken = getLiveQuizAccessToken();
  const [session, setSession] = useState(() =>
    initialSession ? normalizeLiveQuizSession(initialSession) : null,
  );
  const [connectionStatus, setConnectionStatus] = useState("idle");
  const [transport, setTransport] = useState("idle");
  const [error, setError] = useState(null);
  const connectionStatusRef = useRef("idle");

  const updateConnectionStatus = useCallback((nextStatus) => {
    connectionStatusRef.current = nextStatus;
    setConnectionStatus((previousStatus) =>
      previousStatus === nextStatus ? previousStatus : nextStatus,
    );
  }, []);

  const applySession = useCallback((payload, nextTransport = "polling") => {
    const normalizedSession = normalizeLiveQuizSession(payload);

    startTransition(() => {
      setSession(normalizedSession);
      setTransport(nextTransport);
      setError(null);
    });
  }, []);

  const fetchSessionState = useCallback(
    async (nextTransport = "polling") => {
      if (!enabled || !code || !accessToken) return;

      try {
        const response = await liveQuizApi.getSessionState(code);
        applySession(response.data, nextTransport);
      } catch (nextError) {
        setError(nextError);
      }
    },
    [accessToken, applySession, code, enabled],
  );

  useEffect(() => {
    if (!initialSession) return;
    applySession(initialSession, "initial");
  }, [applySession, initialSession]);

  useEffect(() => {
    if (!enabled || !code || !accessToken) {
      updateConnectionStatus("idle");
      setTransport((previousTransport) =>
        previousTransport === "idle" ? previousTransport : "idle",
      );
      return;
    }

    void fetchSessionState("api");
  }, [accessToken, code, enabled, fetchSessionState, updateConnectionStatus]);

  useEffect(() => {
    if (!enabled || !code || !accessToken) return undefined;

    let socket;

    try {
      socket = createLiveQuizSessionSocket({
        code,
        token: accessToken,
        onStatus: (nextStatus) => {
          updateConnectionStatus(nextStatus);

          if (nextStatus === "connected") {
            setTransport("websocket");
            void fetchSessionState("websocket");
          }

          if (
            nextStatus === "error" ||
            nextStatus === "reconnecting" ||
            nextStatus === "closed"
          ) {
            setTransport("polling");
            void fetchSessionState("polling");
          }
        },
        onError: (nextError) => {
          setError(nextError);
          setTransport("polling");
          void fetchSessionState("polling");
        },
        onMessage: (message) => {
          const messageType = String(message.type ?? "").toLowerCase();

          if (
            messageType === "session.started" ||
            messageType === "session.update" ||
            messageType === "session.updated" ||
            messageType === "session.finished" ||
            messageType === "session.state"
          ) {
            applySession(message.payload, "websocket");
            return;
          }

          if (
            messageType === "connected" &&
            message.payload &&
            typeof message.payload === "object"
          ) {
            applySession(message.payload, "websocket");
            return;
          }

          if (isSessionPayload(message.payload)) {
            applySession(message.payload, "websocket");
            return;
          }

          if (
            messageType.startsWith("session.") ||
            messageType.startsWith("leaderboard.") ||
            messageType.startsWith("participant.") ||
            messageType.startsWith("question.")
          ) {
            void fetchSessionState("polling");
          }
        },
      });

      socket.connect();
    } catch (nextError) {
      setError(nextError);
      updateConnectionStatus("error");
      setTransport("polling");
    }

    return () => {
      socket?.disconnect();
    };
  }, [accessToken, applySession, code, enabled, fetchSessionState, updateConnectionStatus]);

  useEffect(() => {
    if (!enabled || !code || !accessToken) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      if (connectionStatusRef.current === "connected") return;
      void fetchSessionState("polling");
    }, pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    accessToken,
    code,
    enabled,
    fetchSessionState,
    pollIntervalMs,
  ]);

  const refreshSession = useCallback(() => {
    void fetchSessionState("manual");
  }, [fetchSessionState]);

  return {
    session,
    connectionStatus,
    transport,
    error,
    refreshSession,
  };
};
