import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { ensureApiBase } from "../../services/apiBase.js";
import { getStoredAccessToken } from "../../services/Users.service.js";
import { downloadMaterialFile } from "../../services/materialDownloads.js";
import { apiErrorText } from "../../utils/apiErrors.js";
import { materialPreviewKind } from "../../utils/materialPreview.js";

function Slide({ data }) {
  const container = useRef(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const element = container.current;
    const resize = () => setScale(Math.min(1.5, element.clientWidth / 960));
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const height = 960 * data.height / data.width;
  const fontScale = 960 / (data.width / 12700);
  return <div ref={container} className="mx-auto w-full max-w-[1440px]">
    <div className="relative overflow-hidden shadow-xl" style={{ height: height * scale }}>
      <div style={{ position: "absolute", width: 960, height, backgroundColor: data.background, transform: `scale(${scale})`, transformOrigin: "top left", color: "#111827" }}>
        {data.elements.map((item, index) => <div key={index} style={{ position: "absolute", left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`, transform: `rotate(${item.rotation || 0}deg)`, backgroundColor: item.fill || "transparent", overflow: "auto" }}>
          {item.type === "image" ? <img src={item.src} alt={`Slayddagi ${index + 1}-rasm`} draggable={false} className="h-full w-full object-contain" /> : <div className="flex h-full flex-col px-1" style={{ justifyContent: item.vertical === "ctr" ? "center" : item.vertical === "b" ? "end" : "start" }}>
            {item.paragraphs.map((paragraph, n) => <p key={n} style={{ textAlign: paragraph.align, whiteSpace: "pre-wrap", overflowWrap: "break-word", margin: 0, lineHeight: 1.18 }}>{paragraph.runs.map((run, r) => <span key={r} style={{ fontSize: run.size * fontScale, fontWeight: run.bold ? 700 : 400, fontStyle: run.italic ? "italic" : "normal", color: run.color || undefined }}>{run.text}</span>)}</p>)}
          </div>}
        </div>)}
      </div>
    </div>
  </div>;
}

export default function MaterialPreview({ resource, onClose }) {
  const [page, setPage] = useState(1), [data, setData] = useState(null), [pdf, setPdf] = useState(null);
  const [busy, setBusy] = useState(true), [error, setError] = useState("");
  const closeButton = useRef(null), dialog = useRef(null);
  const kind = materialPreviewKind(resource);
  useEffect(() => {
    const previous = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; closeButton.current?.focus();
    const key = event => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key === "Tab") {
        const targets = Array.from(dialog.current.querySelectorAll("button:not(:disabled), iframe, [tabindex='0']"));
        if (!targets.length) return;
        if (event.shiftKey && document.activeElement === targets[0]) { event.preventDefault(); targets.at(-1).focus(); }
        else if (!event.shiftKey && document.activeElement === targets.at(-1)) { event.preventDefault(); targets[0].focus(); }
      }
    };
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", key); previous?.focus(); };
  }, [onClose]);
  useEffect(() => {
    const controller = new AbortController(); let url;
    setBusy(true); setError(""); setData(null); setPdf(null);
    if (!kind) { setError("Bu formatni ko‘rish uchun faylni yuklab oching."); setBusy(false); return undefined; }
    const path = `${ensureApiBase()}/api/material-files/${encodeURIComponent(String(resource.id))}/preview/?page=${page}`;
    axios.get(path, { signal: controller.signal, responseType: kind === "pdf" ? "blob" : "json", headers: { Authorization: `Bearer ${getStoredAccessToken()}` } })
      .then(response => {
        if (controller.signal.aborted) return;
        if (kind === "pdf") { url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" })); setPdf(url); }
        else if (response.data && typeof response.data === "object") setData(response.data);
        else setError("Serverdan hujjat ma’lumoti olinmadi.");
      }).catch(failure => { if (!controller.signal.aborted) setError(apiErrorText(failure)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [resource.id, kind, page]);
  async function download() {
    try { await downloadMaterialFile(resource); }
    catch (failure) { setError(apiErrorText(failure)); }
  }
  return <div ref={dialog} role="dialog" aria-modal="true" aria-label={resource.title} className="fixed inset-0 z-[110] flex flex-col bg-slate-950 text-white">
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 md:px-6"><div className="min-w-0"><h2 className="font-semibold">{resource.title}</h2><p className="mt-1 break-all text-xs text-slate-400">{resource.file_name}</p></div><div className="flex items-center gap-2"><button onClick={() => void download()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm">Yuklab olish</button><button ref={closeButton} onClick={onClose} className="rounded-lg border border-slate-600 px-4 py-2 text-sm">Yopish</button></div></header>
    {data?.pages > 1 && <nav aria-label="Hujjat sahifalari" className="flex shrink-0 items-center justify-center gap-4 border-b border-white/10 p-3 text-sm"><button disabled={page <= 1 || busy} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-600 px-3 py-2 disabled:opacity-30">← Oldingi</button><span>{page} / {data.pages}</span><button disabled={page >= data.pages || busy} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-600 px-3 py-2 disabled:opacity-30">Keyingi →</button></nav>}
    {busy && <p role="status" className="p-6 text-center text-slate-300">Material ochilmoqda…</p>}
    {error && <p role="alert" className="m-4 rounded-xl bg-red-950 p-4 text-red-200">{error}</p>}
    {pdf && <iframe src={pdf} title={resource.title} className="min-h-0 w-full flex-1 bg-white" />}
    {data && <main className="min-h-0 flex-1 overflow-auto p-4 md:p-6">{data.format === "slides" ? <Slide data={data} /> : <article className="mx-auto max-w-4xl select-text rounded-xl bg-white p-6 text-slate-900 shadow-xl md:p-10"><div className="whitespace-pre-wrap break-words text-base leading-8">{data.text || "Hujjatda o‘qiladigan matn topilmadi."}</div>{data.images?.map((image, index) => <img key={index} src={image} alt={`Hujjatdagi ${index + 1}-rasm`} className="mt-5 max-w-full" />)}</article>}{data.notice && <p className="mx-auto mt-4 max-w-5xl text-xs leading-5 text-slate-400">{data.notice}</p>}{data.warnings?.map(note => <p key={note} className="mx-auto mt-2 max-w-5xl text-xs text-amber-300">{note}</p>)}</main>}
  </div>;
}
