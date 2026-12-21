import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
import { getStoredAccessToken } from "./Users.service.js";
import { getStoredUser } from "../utils/auth/currentUser.js";

let flushing = null;
const queueKey = () => `examSecurityQueue:${getStoredUser()?.id ?? "anonymous"}`;
const readQueue = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
};

export const flushExamSecurityEvents = () => {
  if (flushing) return flushing;
  const key = queueKey();
  flushing = (async () => {
    while (getStoredAccessToken() && queueKey() === key) {
      const item = readQueue(key)[0];
      if (!item) break;
      try {
        await axios.post(`${ensureApiBase()}/api/monitoring/event/`, item.payload, {
          headers: { Authorization: `Bearer ${getStoredAccessToken()}` },
        });
        const remaining = readQueue(key).filter(entry => entry.id !== item.id);
        if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining));
        else localStorage.removeItem(key);
      } catch { break; }
    }
  })().finally(() => { flushing = null; });
  return flushing;
};

export const recordExamSecurityEvent = (resource, reason, detail) => {
  const key = queueKey();
  const id = crypto.randomUUID();
  const queue = readQueue(key);
  queue.push({
    id,
    payload: {
      event_type: reason === "started" ? "test_security_started" : "test_security",
      activity_type: "quiz", source: "frontend", status: reason === "started" ? "active" : "warning",
      page: window.location.pathname,
      metadata: { event_id: id, resource, reason, detail, occurred_at: new Date().toISOString() },
    },
  });
  localStorage.setItem(key, JSON.stringify(queue.slice(-100)));
  void flushExamSecurityEvents();
};
