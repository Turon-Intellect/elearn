import { useState } from "react";
import { performCeremony } from "./webauthn.js";
import { errorText, intellect } from "./api.js";
export default function AuthenticatorChallenge({ challenge, onSuccess, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function verify() {
    setBusy(true);
    try { onSuccess(await performCeremony(challenge)); }
    catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  async function reset(event) {
    event.preventDefault(); setBusy(true);
    try {
      await intellect("device-resets/", "post", Object.fromEntries(new FormData(event.currentTarget)));
      setError("So‘rov administratorga yuborildi. Shaxsingiz tekshirilgach qurilma qayta bog‘lanadi.");
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <div role="dialog" aria-modal="true" aria-label="Qurilma tasdig‘i" className="fixed inset-0 z-[100] grid place-items-center overflow-auto bg-slate-950/60 p-5">
    <section className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
      <h2 className="text-xl font-bold">{challenge.purpose === "register" ? "Autentifikatorni bog‘lash" : "Qurilmangizda tasdiqlang"}</h2>
      <p className="text-sm">Qurilma PIN, yuz yoki barmoq izi bilan tasdiqlashi mumkin. Biometrik tasvir serverga yuborilmaydi. Hisobga bitta autentifikator bog‘lanadi.</p>
      <p className="text-sm text-slate-500">Sinxron passkey bir nechta jismoniy qurilmada ishlashi mumkin. Qat’iy siyosatda faqat sinxronlanmaydigan kalit qabul qilinadi.</p>
      {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      <div className="flex gap-3"><button disabled={busy} onClick={verify} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{busy ? "Kutilmoqda…" : "Qurilmada tasdiqlash"}</button><button disabled={busy} onClick={onCancel}>Yopish</button></div>
      <details><summary className="cursor-pointer text-sm">Eski qurilmaga kirish imkoni yo‘q</summary><form onSubmit={reset} className="mt-3 grid gap-3">
        <input required name="hemis_id" placeholder="HEMIS ID" className="rounded-lg border bg-transparent p-2" />
        <input required name="password" type="password" placeholder="Joriy parol" autoComplete="current-password" className="rounded-lg border bg-transparent p-2" />
        <textarea required minLength={10} name="reason" placeholder="Qurilmani almashtirish sababi" className="rounded-lg border bg-transparent p-2" />
        <button disabled={busy} className="rounded-lg border p-2">Adminga so‘rov yuborish</button>
      </form></details>
    </section>
  </div>;
}
