import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "sonner";
import { intellect, rows, errorText } from "./api.js";
import ProctorPolicyForm from "./ProctorPolicyForm.jsx";
import { getStoredAccessToken } from "../../services/Users.service.js";
import { proctorLimitations, proctorTime, confidenceLabel, decisionOptions, sessionLabels } from "../../utils/proctoringUi.js";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900";
const input = "w-full rounded-xl border border-slate-300 bg-transparent p-3 text-sm dark:border-slate-700";
const button = "rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40";
const useProctor = (key, path) => useQuery({ queryKey: ["intellect", "proctor", ...key], queryFn: () => intellect(path) });

function State({ query, children }) {
  if (query.isPending) return <div role="status" className={`${panel} animate-pulse text-slate-500`}>Proktoring ma’lumotlari yuklanmoqda…</div>;
  if (query.isError) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{errorText(query.error)} <button className="underline" onClick={() => query.refetch()}>Qayta urinish</button></div>;
  return children;
}
function Notice() {
  return <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">{proctorLimitations}</aside>;
}
function Badge({ children, source }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${source === "simulation" ? "bg-purple-50 text-purple-800" : source === "camera" ? "bg-teal-50 text-teal-800" : "bg-slate-100 text-slate-700"}`}>{children}</span>;
}
function Deliveries({ event }) {
  if (!event.delivery_count) return null;
  return <details className={panel}><summary className="cursor-pointer text-sm font-semibold">Yetkazilgan xabarlar: {event.delivery_count} ta</summary><p className="mt-3 text-xs text-slate-500">Har yangi UUID uchun haqiqiy server qabul vaqti. Bir xil UUID qayta jo‘natilsa alohida xabar yaratilmaydi. Birinchi 100 tasi ko‘rsatiladi.</p><ol className="mt-4 space-y-2 text-xs">{event.delivery_receipts.map(receipt => <li key={receipt.client_event_id} className="flex flex-wrap justify-between gap-2"><span>{proctorTime(receipt.received_at)}</span><span className="break-all font-mono text-slate-500">{receipt.client_event_id}</span></li>)}</ol></details>;
}
function Context({ value }) {
  if (!value) return null;
  const items = [["Foydalanuvchi", value.user_name], ["Test", value.test_name], ["Kurs", value.course_name], ["Guruh", value.group_name], ["Sessiya holati", sessionLabels[value.session_status] || value.session_status], ["Nazorat", value.mode === "controlled" ? "Nazoratli test" : "Oddiy — kamera o‘chiq"], ["Boshlangan (Toshkent)", proctorTime(value.started_at)], ["Tugash chegarasi", proctorTime(value.deadline)]];
  return <section className={panel}><dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">{items.map(([label, text]) => <div key={label}><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1.5 break-words text-sm font-medium">{text || "—"}</dd></div>)}</dl><p className="mt-5 break-all text-xs text-slate-500">Sessiya: {value.session_id}</p>{!value.context_at_start && <p className="mt-3 text-xs text-amber-700">Eski sessiyada boshlang‘ich kontekst saqlanmagan; hozirgi kurs/guruh ma’lumoti ko‘rsatilmoqda.</p>}</section>;
}
function Pager({ query, page, setPage }) {
  return query.data?.next || query.data?.previous ? <div className="flex items-center justify-center gap-4 text-sm"><button disabled={!query.data.previous} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-30">Oldingi</button><span>{page}-sahifa</span><button disabled={!query.data.next} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-30">Keyingi</button></div> : null;
}
function Timeline({ sessionId, selectedId }) {
  const [page, setPage] = useState(1);
  const query = useProctor(["timeline", sessionId, page], `proctor-events/?exam=${sessionId}&ordering=time&page=${page}`);
  return <section className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-xl font-bold">Sessiya hodisalari ketma-ketligi</h2><span className="text-sm text-slate-500">{query.data?.count ?? "—"} ta qayd</span></div><State query={query}><ol className="space-y-3">{rows(query.data).map(event => <li key={event.id} className={`${panel} ${String(selectedId) === String(event.id) ? "ring-2 ring-blue-400" : ""}`}><div className="flex flex-wrap items-center justify-between gap-3"><Link to={`/intellect/proctor/events/${event.id}`} className="font-semibold text-blue-700 dark:text-blue-300">{event.event_label}</Link><Badge source={event.source}>{event.source_label}</Badge></div><p className="mt-2 text-xs text-slate-500">Server: {proctorTime(event.received_at)}{event.occurrences > 1 ? ` · ${event.occurrences} ta takror birlashtirilgan · Oxirgisi: ${proctorTime(event.last_received_at)}` : ""}</p><p className="mt-3 text-sm">{event.decision_label}</p>{event.source === "camera" && <p className="mt-2 text-xs text-teal-700">Model aniqlagan yuzlar: {event.model_result?.face_count ?? "—"} · Ishonchlilik: {confidenceLabel(event.model_result?.confidence)}</p>}</li>)}</ol>{!rows(query.data).length && <p className={panel}>Bu sessiyada hodisa yo‘q.</p>}</State><Pager query={query} page={page} setPage={setPage} /></section>;
}
function Evidence({ event }) {
  const [imageUrl, setImageUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, [imageUrl]);
  useEffect(() => {
    if (!imageUrl || !event.evidence.expires_at) return undefined;
    const timeout = setTimeout(() => { setImageUrl(null); setError("Kadrning saqlash muddati tugadi."); }, Math.max(0, Date.parse(event.evidence.expires_at) - Date.now()));
    return () => clearTimeout(timeout);
  }, [imageUrl, event.evidence.expires_at]);
  async function open() {
    setBusy(true); setError("");
    try {
      const response = await axios.get(event.evidence.url, { responseType: "blob", headers: { Authorization: `Bearer ${getStoredAccessToken()}` } });
      setImageUrl(URL.createObjectURL(response.data));
    } catch (failure) { setError(failure.response?.status === 410 ? "Kadrning saqlash muddati tugagan yoki rozilik qaytarib olingan." : errorText(failure)); }
    finally { setBusy(false); }
  }
  return <section className={`${panel} space-y-4`}><h2 className="text-lg font-bold">Dalil va uning manbasi</h2><Badge source={event.source}>{event.source_label}</Badge><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{event.evidence.description}</p>
    {event.source === "browser" && <p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">Bu hodisa uchun skrinshot yo‘q. Tugma yoki oynaning o‘zgarishi xabar qilingan; tasvir olinmagan.</p>}
    {event.model_result && <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Model aniqlagan yuzlar soni</dt><dd className="mt-1 text-2xl font-bold">{event.model_result.face_count ?? "—"}</dd></div><div><dt className="text-slate-500">Aniqlangan yuz uchun ishonchlilik</dt><dd className="mt-1 font-semibold">{confidenceLabel(event.model_result.confidence)}</dd></div><div className="sm:col-span-2"><dt className="text-slate-500">Model versiyasi</dt><dd className="mt-1 break-all font-mono text-xs">{event.model_result.model_version || "Ma’lumot yo‘q"}</dd></div>{event.model_result.confidence == null && <p className="text-xs text-slate-500 sm:col-span-2">Model yuz topmaganda ishonchlilik qiymati uydirilmaydi. Yuz topilmasligi xonaning bo‘shligini isbotlamaydi.</p>}</dl>}
    {event.evidence.expires_at && <p className="text-xs text-slate-500">Kadr saqlash chegarasi: {proctorTime(event.evidence.expires_at)}</p>}
    {event.evidence.image_available ? <div className="space-y-3"><button disabled={busy} onClick={() => imageUrl ? setImageUrl(null) : void open()} className={button}>{busy ? "Ochilmoqda…" : imageUrl ? "Kadrni yopish" : "Himoyalangan kadrni ko‘rish"}</button>{imageUrl && <img src={imageUrl} alt="Ushbu kamera hodisasiga tegishli haqiqiy kadr" className="max-h-96 max-w-full rounded-xl" />}</div> : <p className="text-sm text-slate-500">{event.evidence.purged_at ? "Kadr saqlash siyosati bo‘yicha o‘chirilgan." : event.source === "camera" ? "Bu kuzatuvda kadr saqlanmagan. Faqat model metama’lumoti mavjud." : "Ushbu manba uchun tasvir dalili mavjud emas."}</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </section>;
}
function ReviewForm({ event, onSaved }) {
  const [decision, setDecision] = useState(event.review_status === "cleared" ? "not_confirmed" : event.review_status === "pending" ? "" : event.review_status);
  const [note, setNote] = useState(event.review_note || "");
  const [acknowledge, setAcknowledge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(crypto.randomUUID());
  const confirmationEligible = !["started", "resumed", "camera_check"].includes(event.event_type);
  const appliesZero = decision === "confirmed" && event.context.strict && event.source !== "simulation";
  function changed() { requestId.current = crypto.randomUUID(); }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const result = await intellect(`proctor-events/${event.id}/review/`, "post", { review_status: decision, review_note: note, expected_version: event.review_version, request_id: requestId.current, apply_strict_policy: acknowledge });
      await onSaved(result); toast.success("Tekshiruv qarori va auditi saqlandi.");
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <section className={`${panel} space-y-4`}><h2 className="text-lg font-bold">Tekshiruv qarori</h2><p className="text-sm">Hozirgi holat: <b>{event.decision_label}</b></p><form onSubmit={submit} className="space-y-4"><label className="grid gap-2 text-sm font-medium">Qaror<select required className={input} value={decision} onChange={e => { setDecision(e.target.value); setAcknowledge(false); changed(); }}><option value="">Qarorni tanlang</option>{decisionOptions.filter(([value]) => value !== "confirmed" || confirmationEligible).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="grid gap-2 text-sm font-medium">Asoslash va izoh<textarea required minLength={10} maxLength={5000} rows={5} value={note} onChange={e => { setNote(e.target.value); changed(); }} className={input} placeholder="Kontekst va tekshirilgan dalillarga asoslanib qaroringizni yozing." /></label>
    {appliesZero && <label className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-900"><input type="checkbox" checked={acknowledge} onChange={e => setAcknowledge(e.target.checked)} className="mt-1 h-4 w-4 shrink-0" />Holatni mustaqil tekshirdim. Tasdiqlash strict sessiyani to‘xtatishi va yakuniy bahoni 0 qilishi bilan tanishdim. Asl javoblar va natija auditi saqlanadi.</label>}
    {event.source === "simulation" && <p className="text-sm text-purple-700">Bu demo simulyatsiya. Qaror haqiqiy bahoga 0 ball siyosatini qo‘llamaydi.</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}<button disabled={busy || !decision || note.trim().length < 10 || (appliesZero && !acknowledge)} className={button}>{busy ? "Saqlanmoqda…" : "Qarorni saqlash"}</button>
  </form>{event.reviewer_name && <p className="text-xs text-slate-500">Oxirgi tekshiruvchi: {event.reviewer_name} · {proctorTime(event.reviewed_at)}</p>}</section>;
}
function DecisionHistory({ event }) {
  return <section className={`${panel} space-y-4`}><h2 className="text-lg font-bold">Qarorlar tarixi</h2>{event.decision_history.length ? <ol className="space-y-4">{event.decision_history.map(row => <li key={row.id} className="border-l-2 border-blue-200 pl-4"><p className="text-sm font-semibold">{row.decision_label}</p><p className="mt-1 text-xs text-slate-500">{row.reviewer_name} · {proctorTime(row.created_at)}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{row.note}</p>{row.policy_applied && <p className="mt-2 text-xs font-semibold text-red-700">Shu qarordan keyin strict 0 ball siyosati amal qilgan.</p>}</li>)}</ol> : <p className="text-sm text-slate-500">Yangi tekshiruv qarori hali yozilmagan. Avvalgi holat uchun tarix uydirib yaratilmaydi.</p>}</section>;
}
function EventDetail({ id }) {
  const query = useProctor(["event", id], `proctor-events/${id}/`);
  const client = useQueryClient();
  const event = query.data;
  return <div className="space-y-6"><Link to="/intellect/proctor" className="text-sm font-semibold text-blue-600">← Proktoring tekshiruviga qaytish</Link><State query={query}>{event && <><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">{event.event_label}</h2><Link to={`/intellect/proctor/sessions/${event.exam}`} className="rounded-xl border px-4 py-2 text-sm">Sessiyani ochish</Link></div><Notice /><Context value={event.context} /><section className={`${panel} grid gap-4 text-sm sm:grid-cols-3`}><div><p className="text-xs text-slate-500">SERVER QAYD VAQTI (TOSHKENT)</p><p className="mt-2 font-semibold">{proctorTime(event.received_at)}</p></div><div><p className="text-xs text-slate-500">CLIENT VAQTI — MUSTAQIL TASDIQLANMAGAN</p><p className="mt-2">{proctorTime(event.occurred_at)}</p></div><div><p className="text-xs text-slate-500">TAKRORLAR</p><p className="mt-2 font-semibold">{event.occurrences} ta · Oxirgisi: {proctorTime(event.last_received_at || event.received_at)}</p></div>{event.details?.detail && <p className="whitespace-pre-wrap border-t pt-3 text-slate-500 sm:col-span-3">Qayd izohi: {event.details.detail}</p>}</section><Deliveries event={event} /><div className="grid items-start gap-5 lg:grid-cols-2"><Evidence event={event} /><ReviewForm key={`${event.id}-${event.review_version}`} event={event} onSaved={async data => { client.setQueryData(["intellect", "proctor", "event", id], data); await client.invalidateQueries({ queryKey: ["intellect", "proctor"] }); await client.invalidateQueries({ queryKey: ["dashboardSummary"] }); }} /></div><DecisionHistory event={event} /><Timeline sessionId={event.exam} selectedId={id} /></>}</State></div>;
}
function SessionDetail({ id }) {
  const query = useProctor(["session", id], `proctor-sessions/${id}/`);
  const session = query.data;
  return <div className="space-y-6"><Link to="/intellect/proctor" className="text-sm font-semibold text-blue-600">← Proktoring tekshiruviga qaytish</Link><State query={query}>{session && <><h2 className="text-2xl font-bold">{session.test_name}</h2><Notice /><Context value={session} /><div className="grid gap-3 sm:grid-cols-4">{[["Hodisalar", session.counts.total], ["Birlashtirilgan xabarlar", session.counts.occurrences], ["Tekshirilmagan", session.counts.pending], ["Tasdiqlangan", session.counts.confirmed]].map(([label, value]) => <div key={label} className={panel}><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value ?? 0}</p></div>)}</div>{session.result?.percent != null && <div className={panel}><p className="font-semibold">Yakuniy baho: {session.result.percent}%</p>{session.policy_action?.type === "zero_confirmed_violation" && <p className="mt-2 text-sm text-red-700">0 ball vakolatli inson qarori asosida qo‘llangan. Saqlangan javoblarning asl natijasi: {session.result.raw_percent}%.</p>}</div>}<Timeline sessionId={id} /></>}</State></div>;
}
function ProctorList({ catalog }) {
  const [mode, setMode] = useState("sessions");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page: String(page) });
  const query = useProctor(["list", mode, params.toString()], `proctor-${mode === "sessions" ? "sessions" : "events"}/?${params}`);
  function filter(key, value) { setFilters(previous => ({ ...previous, [key]: value })); setPage(1); }
  return <div className="space-y-5"><Notice /><ProctorPolicyForm catalog={catalog} /><div className="flex flex-wrap gap-2">{[["sessions", "Test sessiyalari"], ["events", "Hodisalar"]].map(([key, label]) => <button key={key} onClick={() => { setMode(key); setPage(1); }} className={mode === key ? button : "rounded-xl border px-4 py-2.5 text-sm"}>{label}</button>)}</div><div className={`${panel} grid gap-3 sm:grid-cols-2 lg:grid-cols-5`}><input aria-label="Ism yoki test bo‘yicha qidirish" className={input} placeholder="Ism yoki test nomi…" value={filters.search || ""} onChange={e => filter("search", e.target.value)} /><select aria-label="Kurs" className={input} value={filters.course || ""} onChange={e => filter("course", e.target.value)}><option value="">Barcha kurslar</option>{catalog?.courses.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select><select aria-label="Guruh" className={input} value={filters.group || ""} onChange={e => filter("group", e.target.value)}><option value="">Barcha guruhlar</option>{catalog?.groups.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select><select aria-label="Manba" className={input} value={filters.source || ""} onChange={e => filter("source", e.target.value)}><option value="">Barcha manbalar</option><option value="browser">Brauzer</option><option value="camera">Kamera modeli</option><option value="server">Server</option><option value="simulation">Demo simulyatsiya</option></select><select aria-label="Tekshiruv holati" className={input} value={filters.decision || ""} onChange={e => filter("decision", e.target.value)}><option value="">Barcha qarorlar</option><option value="pending">Tekshirilmagan</option>{decisionOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
    <p className="text-sm text-slate-500">Topildi: {query.data?.count ?? "—"} ta {mode === "sessions" ? "sessiya" : "hodisa"}. Server vaqtlari Toshkent vaqti bilan ko‘rsatiladi.</p>
    <State query={query}><div className="grid gap-4">{rows(query.data).map(row => mode === "sessions" ? <article key={row.id} className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{row.user_name}</h3><p className="mt-1 text-sm">{row.test_name}</p></div><Badge>{sessionLabels[row.session_status] || row.session_status}</Badge></div><p className="mt-3 text-sm text-slate-500">{row.course_name} · {row.group_name}</p><p className="mt-2 text-xs text-slate-500">{proctorTime(row.started_at)} · {row.counts.total} hodisa · {row.counts.pending} ta tekshirilmagan</p><Link to={`/intellect/proctor/sessions/${row.id}`} className="mt-4 inline-block text-sm font-semibold text-blue-600">Sessiya va ketma-ketlikni tekshirish →</Link></article> : <article key={row.id} className={panel}><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold">{row.event_label}</h3><p className="mt-2 text-sm">{row.user_name} · {row.context.test_name}</p></div><Badge source={row.source}>{row.source_label}</Badge></div><p className="mt-3 text-xs text-slate-500">{row.context.course_name} · {row.context.group_name} · Server: {proctorTime(row.received_at)}</p><p className="mt-2 text-sm">{row.decision_label}{row.occurrences > 1 ? ` · ${row.occurrences} ta takror birlashtirilgan` : ""}</p><Link to={`/intellect/proctor/events/${row.id}`} className="mt-4 inline-block text-sm font-semibold text-blue-600">Tafsilot va dalillar →</Link></article>)}</div>{!rows(query.data).length && <p className={panel}>Filtr bo‘yicha proktoring qaydi topilmadi.</p>}</State><Pager query={query} page={page} setPage={setPage} />
  </div>;
}
export default function ProctorPage({ catalog }) {
  const { eventId, sessionId } = useParams();
  if (eventId) return <EventDetail id={eventId} />;
  if (sessionId) return <SessionDetail id={sessionId} />;
  return <ProctorList catalog={catalog} />;
}
