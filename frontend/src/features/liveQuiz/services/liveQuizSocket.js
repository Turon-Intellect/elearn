// @ts-check

import { createSocketUrl } from "../../../services/socketUrl.js";

const noop = () => {};

const FATAL_CLOSE_CODES = new Set([1008, 4001, 4003, 4401, 4403]);

const readSocketPayload = async (payload) => {
  if (typeof payload === "string") return payload;

  if (typeof Blob !== "undefined" && payload instanceof Blob) {
    return payload.text();
  }

  if (payload instanceof ArrayBuffer) {
    return typeof TextDecoder !== "undefined"
      ? new TextDecoder().decode(payload)
      : "";
  }

  if (ArrayBuffer.isView(payload)) {
    return typeof TextDecoder !== "undefined"
      ? new TextDecoder().decode(payload)
      : "";
  }

  if (payload == null) return "";

  return typeof payload === "object" ? JSON.stringify(payload) : String(payload);
};

const parseSocketMessage = async (payload) => {
  const rawPayload = await readSocketPayload(payload);

  try {
    return JSON.parse(rawPayload);
  } catch {
    return {
      type: "unknown",
      payload: rawPayload,
    };
  }
};

const toSocketEnvelope = (message) => {
  if (!message || typeof message !== "object") {
    return {
      type: "unknown",
      payload: message,
      raw: message,
    };
  }

  return {
    type: String(message.type ?? message.event ?? "unknown"),
    payload:
      message.payload ??
      message.session ??
      message.stats ??
      message.data ??
      message,
    raw: message,
  };
};

export class LiveQuizSocket {
  constructor({
    url,
    reconnectDelayMs = 2000,
    pingIntervalMs = 20000,
    onStatus = noop,
    onMessage = noop,
    onError = noop,
  }) {
    this.url = url;
    this.reconnectDelayMs = reconnectDelayMs;
    this.pingIntervalMs = pingIntervalMs;
    this.onStatus = onStatus;
    this.onMessage = onMessage;
    this.onError = onError;
    this.socket = null;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.reconnectCount = 0;
    this.manuallyClosed = false;
  }

  setStatus(status) {
    this.onStatus(status);
  }

  connect() {
    if (import.meta.env.VITE_DEMO_MODE === "true") {
      this.setStatus("closed");
      return;
    }
    if (typeof WebSocket === "undefined") {
      this.onError(new Error("Brauzer WebSocketni qo'llamaydi."));
      this.setStatus("error");
      return;
    }

    this.manuallyClosed = false;
    this.clearReconnectTimer();
    this.setStatus(this.reconnectCount > 0 ? "reconnecting" : "connecting");

    if (this.socket && this.socket.readyState !== WebSocket.CLOSED) {
      this.socket.close();
    }

    const socket = new WebSocket(this.url);
    this.socket = socket;

    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.reconnectCount = 0;
      this.setStatus("connected");
      this.startPing();
    };

    socket.onmessage = async (event) => {
      if (this.socket !== socket) return;

      const message = await parseSocketMessage(event.data);
      const envelope = toSocketEnvelope(message);
      this.onMessage(envelope);
    };

    socket.onerror = () => {
      if (this.socket !== socket) return;
      this.onError(new Error("WebSocket ulanishida xatolik."));
      this.setStatus("error");
    };

    socket.onclose = (event) => {
      if (this.socket === socket) {
        this.socket = null;
      }

      this.stopPing();

      if (this.manuallyClosed) {
        this.setStatus("closed");
        return;
      }

      if (FATAL_CLOSE_CODES.has(event.code)) {
        this.onError(
          new Error(
            event.reason
              ? `WebSocket yopildi (${event.code}): ${event.reason}`
              : `WebSocket yopildi (${event.code}).`,
          ),
        );
        this.setStatus("error");
        return;
      }

      this.scheduleReconnect();
    };
  }

  startPing() {
    this.stopPing();

    this.pingTimer = window.setInterval(() => {
      this.send({ type: "ping" });
    }, this.pingIntervalMs);
  }

  stopPing() {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  clearReconnectTimer() {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  scheduleReconnect() {
    this.clearReconnectTimer();
    this.reconnectCount += 1;
    this.setStatus("reconnecting");

    const timeoutMs = Math.min(this.reconnectDelayMs * this.reconnectCount, 8000);

    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, timeoutMs);
  }

  send(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;

    this.socket.send(JSON.stringify(payload));
  }

  disconnect() {
    this.manuallyClosed = true;
    this.clearReconnectTimer();
    this.stopPing();

    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}

export const createLiveQuizStatsSocket = ({ token, ...options }) => {
  return new LiveQuizSocket({
    url: createSocketUrl(`/ws/live-quiz/stats/?token=${encodeURIComponent(token)}`),
    ...options,
  });
};

export const createLiveQuizSessionSocket = ({ code, token, ...options }) => {
  return new LiveQuizSocket({
    url: createSocketUrl(
      `/ws/live-quiz/session/${encodeURIComponent(code)}/?token=${encodeURIComponent(token)}`,
    ),
    ...options,
  });
};
