import { useState } from "react";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ensureApiBase } from "../../../../services/apiBase.js";
import { getStoredAccessToken } from "../../../../services/Users.service.js";
import { getUserRole } from "../../../../utils/auth/currentUser.js";

export default function VideoUpload({ sections, onUploaded }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  if (import.meta.env.VITE_DEMO_MODE !== "true" || !["teacher", "admin"].includes(getUserRole())) return null;
  const availableSections = Array.isArray(sections) ? sections : [];

  const upload = async (event) => {
    event.preventDefault();
    const payload = new FormData(event.currentTarget);
    const file = payload.get("video_file");
    if (!file?.size || (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name))) {
      setError("Video faylni tanlang (MP4 yoki WebM tavsiya etiladi).");
      return;
    }
    setUploading(true);
    setProgress(0);
    setError("");
    try {
      const response = await axios.post(`${ensureApiBase()}/api/videos/`, payload, {
        headers: { Authorization: `Bearer ${getStoredAccessToken()}` },
        onUploadProgress: ({ loaded, total }) => setProgress(total ? Math.round(loaded / total * 100) : 0),
      });
      await queryClient.invalidateQueries({ queryKey: ["getVideos"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboardSummary"] });
      onUploaded(response.data);
      setOpen(false);
      toast.success("Video saqlandi");
    } catch (uploadError) {
      const detail = uploadError.response?.data;
      setError(typeof detail?.detail === "string" ? detail.detail : "Video saqlanmadi. Faylni tekshirib, qayta urinib ko‘ring.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex justify-end">
      <button type="button" disabled={!availableSections.length} onClick={() => setOpen(true)} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Video yuklash</button>
      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <form onSubmit={upload} role="dialog" aria-modal="true" aria-labelledby="video-upload-title" className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
            <h2 id="video-upload-title" className="text-xl font-semibold">Video yuklash</h2>
            <fieldset disabled={uploading} className="space-y-4 disabled:opacity-60">
              <label className="block text-sm">Bo‘lim
                <select name="section" required className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-2 dark:bg-slate-800">
                  {availableSections.map(section => <option key={section.id} value={section.id}>{section.title}</option>)}
                </select>
              </label>
              <label className="block text-sm">Video nomi
                <input name="title" required maxLength={255} autoFocus className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-2" />
              </label>
              <label className="block text-sm">Dars tavsifi
                <textarea name="small_description" required rows={3} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent p-2" />
              </label>
              <label className="block text-sm">Video fayl
                <input name="video_file" type="file" accept="video/*,.mp4,.webm,.mov,.m4v" required className="mt-2 block w-full text-sm" />
              </label>
            </fieldset>
            {uploading ? <p role="status" className="text-sm">{progress < 100 ? `Yuklanmoqda: ${progress}%` : "Saqlanmoqda…"}</p> : null}
            {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
            <div className="flex justify-end gap-3">
              <button type="button" disabled={uploading} onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2">Bekor qilish</button>
              <button type="submit" disabled={uploading} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Saqlash</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
