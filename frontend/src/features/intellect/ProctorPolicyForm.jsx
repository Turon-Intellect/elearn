import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { intellect, rows, errorText } from "./api.js";

const defaults = { mode: "ordinary", strict: false, warning_limit: 3, track_pointer: true, pointer_grace_ms: 1500, shuffle_options: true, camera_enabled: false, store_camera_frames: false, evidence_retention_hours: 24 };
export default function ProctorPolicyForm({ catalog }) {
  const [course, setCourse] = useState("");
  const [policy, setPolicy] = useState(defaults);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["intellect", "audience-policy", course], queryFn: () => intellect(`audiences/?course=${course}`), enabled: Boolean(course) });
  const audience = rows(query.data)[0];
  useEffect(() => { if (query.isSuccess) setPolicy({ ...defaults, ...audience?.security_policy }); }, [query.isSuccess, audience]);
  function change(key, value) {
    setMessage("");
    setPolicy(old => { const next = { ...old, [key]: value }; if (next.mode !== "controlled") next.camera_enabled = false; if (!next.camera_enabled) next.store_camera_frames = false; return next; });
  }
  async function save(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await intellect(audience ? `audiences/${audience.id}/` : "audiences/", audience ? "patch" : "post", { ...(audience ? {} : { course: Number(course) }), security_policy: policy });
      await client.invalidateQueries({ queryKey: ["intellect", "audience-policy", course] });
      setMessage("Siyosat saqlandi. Yangi sessiyalarda qo‘llanadi.");
    } catch (failure) { setMessage(errorText(failure)); }
    finally { setBusy(false); }
  }
  if (catalog?.role !== "admin") return null;
  return <details className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"><summary className="cursor-pointer font-semibold">Kurs uchun nazorat siyosati</summary><form onSubmit={save} className="mt-4 space-y-4 text-sm">
    <select aria-label="Siyosat uchun kurs" value={course} onChange={e => { setCourse(e.target.value); setMessage(""); }} className="w-full rounded-lg border bg-transparent p-3"><option value="">Kursni tanlang</option>{catalog.courses?.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
    {course && query.isSuccess && <>
      <label className="block">Test rejimi<select value={policy.mode} onChange={e => change("mode", e.target.value)} className="ml-3 rounded-lg border bg-transparent p-2"><option value="ordinary">Oddiy — doimiy kamera o‘chiq</option><option value="controlled">Nazoratli</option></select></label>
      {[ ["strict", "Strict: inson tasdiqlagan qoidabuzarlikda 0 ball"], ["track_pointer", "Kursor oynadan chiqishini qayd etish"], ["shuffle_options", "Javob variantlarini aralashtirish"] ].map(([key, label]) => <label key={key} className="flex items-center gap-3"><input type="checkbox" checked={policy[key]} onChange={e => change(key, e.target.checked)} />{label}</label>)}
      <label className="flex items-center gap-3"><input type="checkbox" disabled={policy.mode !== "controlled"} checked={policy.camera_enabled} onChange={e => change("camera_enabled", e.target.checked)} />Rozilik va brauzer ruxsati bilan kamerada yuzlar sonini tekshirish</label>
      <label className="flex items-center gap-3"><input type="checkbox" disabled={!policy.camera_enabled} checked={policy.store_camera_frames} onChange={e => change("store_camera_frames", e.target.checked)} />Alohida rozilik bilan signalga tegishli kadrni saqlash</label>
      {policy.store_camera_frames && <label className="block">Kadrni saqlash muddati (1–168 soat)<input required type="number" min="1" max="168" value={policy.evidence_retention_hours} onChange={e => change("evidence_retention_hours", Number(e.target.value))} className="ml-3 w-24 rounded-lg border bg-transparent p-2" /></label>}
      <label className="block">Kursor uchun kutish (250–10000 ms)<input type="number" min="250" max="10000" value={policy.pointer_grace_ms} onChange={e => change("pointer_grace_ms", Number(e.target.value))} className="ml-3 w-28 rounded-lg border bg-transparent p-2" /></label>
      <p className="text-slate-500">Brauzer signali va noaniq AI taxmini o‘zicha 0 ball bermaydi. Mavjud sessiya boshlanishdagi siyosatini saqlaydi. Kurs auditoriyasi o‘zgarmaydi.</p>
      <button disabled={busy} className="rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white disabled:opacity-40">{busy ? "Saqlanmoqda…" : "Siyosatni saqlash"}</button>
    </>}
    {query.isError && <p role="alert" className="text-red-600">{errorText(query.error)}</p>}{message && <p role="status">{message}</p>}
  </form></details>;
}
