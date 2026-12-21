import { useEffect, useRef, useState } from "react";
import { intellect, errorText } from "./api.js";

export function stopCamera(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export async function requestExamCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error("Kamera uchun HTTPS yoki localhost va mos brauzer kerak.");
  return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
}

export default function ControlledCamera({ exam, stream, onRevoke, onIncident }) {
  const preview = useRef(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const video = preview.current;
    if (!video || !stream || exam.status !== "active" || !exam.camera?.consent_active || exam.mode !== "controlled") return undefined;
    video.srcObject = stream;
    let disposed = false;
    let sending = false;
    const controller = new AbortController();
    const sample = async () => {
      if (disposed || sending || !video.videoWidth || stream.getVideoTracks().every(track => track.readyState !== "live")) return;
      sending = true;
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(640 / video.videoWidth, 480 / video.videoHeight, 1);
        canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
        if (!blob || disposed) return;
        const data = new FormData();
        data.append("frame", blob, "camera.jpg"); data.append("event_id", crypto.randomUUID()); data.append("occurred_at", new Date().toISOString());
        const value = await intellect(`exams/${exam.id}/camera-frame/`, "post", data, { signal: controller.signal });
        if (!disposed) { setResult(value); setMessage(""); }
      } catch (failure) { if (!disposed) setMessage(errorText(failure)); }
      finally { sending = false; }
    };
    const ended = () => { if (!disposed) { setMessage("Kamera uzildi. Brauzer ruxsatini tekshiring."); onIncident("camera_unavailable", "Kamera oqimi brauzerda uzildi; tasvirli dalil yo‘q."); } };
    stream.getVideoTracks().forEach(track => track.addEventListener("ended", ended));
    const first = setTimeout(() => void sample(), 2000);
    const interval = setInterval(() => void sample(), 20000);
    return () => { disposed = true; controller.abort(); clearTimeout(first); clearInterval(interval); stream.getVideoTracks().forEach(track => track.removeEventListener("ended", ended)); video.srcObject = null; };
  }, [exam.id, exam.mode, exam.status, exam.camera?.consent_active, stream, onIncident]);
  async function revoke() {
    setBusy(true); stopCamera(stream);
    try { await onRevoke(); }
    catch (failure) { setMessage(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <aside className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950">
    <div className="flex flex-wrap items-center justify-between gap-3"><b>Nazoratli test: kamera tekshiruvi</b><button disabled={busy} onClick={() => void revoke()} className="rounded-lg border border-teal-500 px-3 py-2 disabled:opacity-40">Kamerani to‘xtatish va rozilikni qaytarish</button></div>
    <video ref={preview} autoPlay muted playsInline aria-label="Kamera ko‘rinishi" className="max-h-40 w-52 rounded-lg bg-black" />
    <p>Lokal model faqat yuzlarni sanaydi. Shaxs, jonlilik, telefon yoki ikkinchi monitorni aniqlamaydi. Model taxmini avtomatik 0 ball bermaydi.</p>
    <p>{exam.camera?.frame_storage_consent ? `Faqat signalga tegishli kadr saqlanadi; ko‘pi bilan ${exam.policy.evidence_retention_hours} soat. Vakolatli tekshiruvchi ko‘ra oladi.` : "Kadrlar saqlanmaydi; model natijasi va versiyasi qayd etiladi."}</p>
    {result && <p role="status">Oxirgi tahlil: model aniqlagan yuzlar — {result.face_count ?? "—"}. {result.face_count !== 1 && "Inson tekshiruvi kerak; bu yakuniy xulosa emas."}</p>}
    {message && <p role="alert" className="text-red-800">{message}</p>}
  </aside>;
}
