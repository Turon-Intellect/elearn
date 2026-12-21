import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function CameraCaptureDialog({ title = "Face ID orqali tasdiqlash", busy, error, onCapture, onClose }) {
  const videoRef = useRef(null);
  const [cameraError, setCameraError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Kamera uchun localhost yoki HTTPS manzilini oching.");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false });
        if (stopped) { stream.getTracks().forEach(track => track.stop()); return; }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch (failure) {
        if (!stopped) setCameraError(failure.name === "NotAllowedError" ? "Kameraga ruxsat berilmadi. Brauzer sozlamalaridan kamerani yoqing." : "Kamera ochilmadi. Ulanganini va ruxsatlarni tekshiring.");
      }
    };
    void start();
    return () => { stopped = true; stream?.getTracks().forEach(track => track.stop()); };
  }, []);

  const capture = () => {
    const video = videoRef.current;
    if (!video?.videoWidth || busy) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    onCapture(canvas.toDataURL("image/jpeg", 0.9));
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="face-camera-title" className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
        <h2 id="face-camera-title" className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-slate-500">Kameraga to‘g‘ri qarang. Yuzingiz to‘liq ko‘rinsin va yoningizda boshqa odam bo‘lmasin.</p>
        <video ref={videoRef} autoPlay muted playsInline onLoadedData={() => setReady(true)} className="aspect-[4/3] w-full rounded-xl bg-black object-cover" />
        {cameraError || error ? <p role="alert" className="text-sm text-red-600">{cameraError || error}</p> : null}
        <div className="flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border px-4 py-2">Bekor qilish</button>
          <button type="button" onClick={capture} disabled={!ready || busy || Boolean(cameraError)} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? "Tekshirilmoqda…" : "Yuzni tasdiqlash"}</button>
        </div>
      </div>
    </div>, document.body
  );
}
