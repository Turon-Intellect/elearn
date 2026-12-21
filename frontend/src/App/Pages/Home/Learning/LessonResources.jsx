import { useCallback, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { ensureApiBase } from "../../../../services/apiBase.js";
import { getStoredAccessToken } from "../../../../services/Users.service.js";
import { getUserRole } from "../../../../utils/auth/currentUser.js";
import { useQuery } from "@tanstack/react-query";
import { materialKinds, materialConfig, formatFileSize, safeMaterialLink, validateMaterialInput } from "../../../../utils/materialFiles.js";
import { downloadMaterialFile } from "../../../../services/materialDownloads.js";
import MaterialPreview from "../../../../features/materials/MaterialPreview.jsx";
import { materialPreviewKind } from "../../../../utils/materialPreview.js";

const tabs = materialKinds;

export default function LessonResources({ video, onChanged }) {
  const [tab, setTab] = useState("presentation");
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState("presentation");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [loadingId, setLoadingId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [progress, setProgress] = useState(0);
  const canManage = ["teacher", "admin"].includes(getUserRole());
  const resources = video.resources || [];
  const headers = { Authorization: `Bearer ${getStoredAccessToken()}` };
  const policy = useQuery({ queryKey: ["material-upload-policy"], queryFn: async () => (await axios.get(`${ensureApiBase()}/api/intellect/materials/upload-policy/`, { headers })).data, staleTime: 60000 });
  const config = materialConfig(kind, policy.data);

  const closePreview = useCallback(() => setPreview(null), []);

  const openFile = async (resource) => {
    setLoadingId(resource.id);
    try {
      await downloadMaterialFile(resource);
    } catch { toast.error("Material faylini yuklab bo‘lmadi."); }
    finally { setLoadingId(null); }
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setProgress(0);
    const payload = new FormData(event.currentTarget);
    payload.set("video", video.id);
    if (!payload.get("file")?.size) payload.delete("file");
    try {
      validateMaterialInput({ kind, file: payload.get("file"), external_url: String(payload.get("external_url") || ""), lecture_text: String(payload.get("lecture_text") || ""), existingFile: Boolean(editing?.file_name) }, policy.data);
      await axios({ url: `${ensureApiBase()}/api/intellect/materials/${editing ? `${editing.id}/` : ""}`, method: editing ? "patch" : "post", data: payload, headers,
        onUploadProgress: ({ loaded, total }) => setProgress(total ? Math.round(loaded / total * 100) : 0),
      });
      await onChanged();
      setTab(kind);
      setAdding(false);
      toast.success("Dars materiali saqlandi.");
    } catch (failure) {
      const data = failure.response?.data;
      setError(data?.detail || data?.file?.[0] || data?.external_url?.[0] || data?.non_field_errors?.[0] || failure.message || "Materialni saqlab bo‘lmadi.");
    } finally { setBusy(false); }
  };

  const remove = async (resource) => {
    setLoadingId(resource.id);
    try {
      await axios.delete(`${ensureApiBase()}/api/intellect/materials/${resource.id}/`, { headers });
      await onChanged();
      toast.success("Material o‘chirildi.");
    } catch { toast.error("Materialni o‘chirib bo‘lmadi."); }
    finally { setLoadingId(null); }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/80">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
        <h3 className="font-semibold">Dars materiallari</h3>
        {canManage ? <button onClick={() => { setEditing(null); setKind(tab); setAdding(true); setError(""); }} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white">Material qo‘shish</button> : null}
      </div>
      <div className="flex flex-wrap gap-2 px-4 pt-4" role="tablist" aria-label="Dars materiallari">
        {tabs.map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} aria-controls={`resource-panel-${video.id}`} onClick={() => setTab(value)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === value ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>{label} <span className="opacity-70">({resources.filter(item => item.kind === value).length})</span></button>)}
      </div>
      <div id={`resource-panel-${video.id}`} role="tabpanel" className="space-y-4 p-4">
        {!resources.some(item => item.kind === tab) ? <p className="py-4 text-sm text-slate-500">Bu mavzu uchun {tabs.find(item => item[0] === tab)?.[1].toLowerCase()} hali qo‘shilmagan.</p> : null}
        {resources.filter(item => item.kind === tab).map(resource => (
          <article key={resource.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h4 className="font-semibold">{resource.title}</h4>{resource.file_name ? <p className="mt-1 break-all text-xs text-slate-500">{resource.file_name} {resource.file_size ? `· ${formatFileSize(resource.file_size)}` : ""}</p> : null}</div>
              <div className="flex flex-wrap gap-2">
                {resource.download_url ? <>
                  {materialPreviewKind(resource) ? <button onClick={() => setPreview(resource)} className="rounded-lg border px-3 py-2 text-sm">Ko‘rish</button> : null}
                  <button disabled={loadingId === resource.id} onClick={() => void openFile(resource)} className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">Yuklab olish</button>
                </> : null}
                {safeMaterialLink(resource.external_url) && <a href={safeMaterialLink(resource.external_url)} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 dark:text-blue-300">Havolani ochish ↗</a>}
                {canManage && <button disabled={loadingId === resource.id} onClick={() => { setEditing(resource); setKind(resource.kind); setAdding(true); setError(""); }} className="rounded-lg border px-3 py-2 text-sm">Tahrirlash</button>}
                {canManage ? <button disabled={loadingId === resource.id} onClick={() => void remove(resource)} className="rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600">O‘chirish</button> : null}
              </div>
            </div>
            {resource.lecture_text ? <div className="mt-4 max-h-[32rem] select-text overflow-y-auto whitespace-pre-wrap break-words border-t border-slate-100 pt-4 text-sm leading-7 dark:border-slate-800">{resource.lecture_text}</div> : null}
          </article>
        ))}
      </div>
      {adding ? <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4">
        <form key={editing?.id || "new"} onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="resource-form-title" className="my-auto w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
          <h2 id="resource-form-title" className="text-xl font-semibold">{editing ? "Dars materialini tahrirlash" : "Dars materiali qo‘shish"}</h2>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm">Material turi<select name="kind" value={kind} onChange={event => setKind(event.target.value)} className="mt-1 w-full rounded-lg border bg-transparent p-2 dark:bg-slate-800">{tabs.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="block text-sm">Nomi<input name="title" required defaultValue={editing?.title || ""} maxLength={255} className="mt-1 w-full rounded-lg border bg-transparent p-2" /></label>
            {kind === "lecture" ? <label className="block text-sm">Ma’ruza matni<textarea name="lecture_text" defaultValue={editing?.lecture_text || ""} rows={7} className="mt-1 w-full rounded-lg border bg-transparent p-2" placeholder="Matnni shu yerga kiriting yoki quyida fayl yuklang." /></label> : null}
            <label className="block text-sm">{editing?.file_name ? "Faylni almashtirish (ixtiyoriy)" : "Fayl (havola berilsa ixtiyoriy)"}<input name="file" type="file" accept={config.extensions.join(",")} className="mt-2 block max-w-full text-sm" /></label>
            <p className="text-xs text-slate-500">{formatFileSize(config.max_bytes)} gacha. {config.extensions.join(", ").replaceAll(".", "").toUpperCase()}</p>
            {editing?.file_name && <p className="text-xs text-slate-500">Joriy fayl: {editing.file_name}</p>}
            <label className="block text-sm">Havola (ixtiyoriy)<input name="external_url" type="url" maxLength={2048} defaultValue={editing?.external_url || ""} placeholder="https://..." className="mt-1 w-full rounded-lg border bg-transparent p-2" /><span className="mt-1 block text-xs text-slate-500">Fayl o‘rniga yoki faylga qo‘shimcha havola kiritishingiz mumkin.</span></label>
          </fieldset>
          {busy && <p role="status" className="text-sm text-blue-600">{progress < 100 ? `Yuklanmoqda: ${progress}%` : "Saqlanmoqda…"}</p>}
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setAdding(false)} className="rounded-lg border px-4 py-2">Bekor qilish</button><button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">{busy ? "Saqlanmoqda…" : "Saqlash"}</button></div>
        </form>
      </div> : null}
      {preview ? <MaterialPreview resource={preview} onClose={closePreview} /> : null}
    </section>
  );
}
