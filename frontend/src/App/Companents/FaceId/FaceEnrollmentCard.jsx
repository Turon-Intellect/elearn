import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "sonner";
import { ensureApiBase } from "../../../services/apiBase.js";
import { getStoredAccessToken } from "../../../services/Users.service.js";

export default function FaceEnrollmentCard() {
  const [busy, setBusy] = useState(false);
  const endpoint = `${ensureApiBase()}/api/face-id/enroll/`;
  const headers = { Authorization: `Bearer ${getStoredAccessToken()}` };
  const status = useQuery({ queryKey: ["faceEnrollment"], queryFn: async () => (await axios.get(endpoint, { headers })).data });
  const save = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      await axios.post(endpoint, new FormData(form), { headers });
      form.reset();
      await status.refetch();
      toast.success("Face ID uchun namuna rasmi saqlandi.");
    } catch (failure) {
      const data = failure.response?.data;
      toast.error(data?.detail || data?.reference_image?.[0] || "Namuna rasmi saqlanmadi.");
    } finally { setBusy(false); }
  };
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-lg font-semibold">Face ID</h2>
      <p className="text-sm text-slate-500">Har bir testni boshlash yoki davom ettirishdan oldin FaceID talab qilinadi. {status.data?.enrolled ? "Namuna rasmi saqlangan." : "Testlarga kirish uchun yuzingiz aniq ko‘ringan namuna rasmini kiriting."} Rasm maxfiy saqlanadi.</p>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Namuna rasmi<input required name="reference_image" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block max-w-full text-sm" /></label>
        <label className="text-sm">Joriy parol<input required name="password" type="password" autoComplete="current-password" className="mt-1 block rounded-lg border bg-transparent p-2" /></label>
        <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saqlanmoqda…" : "Namuna rasmini saqlash"}</button>
      </form>
      {status.isError ? <p className="text-sm text-red-600">Face ID holatini olishda xatolik yuz berdi.</p> : null}
    </section>
  );
}
