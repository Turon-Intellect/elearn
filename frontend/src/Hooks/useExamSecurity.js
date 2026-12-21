import { useCallback, useEffect, useRef, useState } from "react";
import { installExamSecurityEvents } from "../utils/examSecurityEvents.js";
import { flushExamSecurityEvents, recordExamSecurityEvent } from "../services/examSecurity.js";

export default function useExamSecurity({ active, resource }) {
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const resourceRef = useRef(resource);
  useEffect(() => { resourceRef.current = resource; }, [resource]);

  const resume = useCallback(async () => {
    setError("");
    try {
      if (document.documentElement.requestFullscreen && document.fullscreenEnabled !== false && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (!started) recordExamSecurityEvent(resourceRef.current, "started", "Test nazorati ishga tushirildi.");
      setStarted(true);
      setPaused(false);
      void flushExamSecurityEvents();
    } catch { setError("To‘liq ekran ochilmadi. Brauzer ruxsatini tekshirib, qayta bosing."); }
  }, [started]);

  useEffect(() => {
    if (!active || !started) return undefined;
    return installExamSecurityEvents({ document, window, onIncident: (reason, detail) => {
      recordExamSecurityEvent(resourceRef.current, reason, detail);
      setCount(previous => previous + 1);
      setMessage(detail);
      setPaused(true);
    } });
  }, [active, started]);

  useEffect(() => () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  return { ready: started && !paused, started, count, message, error, resume };
}
