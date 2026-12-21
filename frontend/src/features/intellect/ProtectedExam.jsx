import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { intellect, errorText, rows } from "./api.js";
import ControlledCamera, { requestExamCamera, stopCamera } from "./ControlledCamera.jsx";
import { proctorLimitations, sessionLabels } from "../../utils/proctoringUi.js";
import useTestFaceEntry from "../../Hooks/useTestFaceEntry.jsx";

export default function ProtectedExam({ source: suppliedSource, sourceId: suppliedId, catalog }) {
  const faceEntry = useTestFaceEntry();
  const [params] = useSearchParams();
  const [selection, setSelection] = useState(suppliedId || params.get("quiz") || "");
  const [source, setSource] = useState(suppliedSource || (params.get("source") === "category" ? "category" : "section"));
  const [exam, setExam] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(""), [remaining, setRemaining] = useState(0), [warning, setWarning] = useState("");
  const [consent, setConsent] = useState(false), [cameraConsent, setCameraConsent] = useState(false), [frameConsent, setFrameConsent] = useState(false);
  const [stream, setStream] = useState(null);
  const pending = useRef({}), current = useRef(null), camera = useRef(null), queue = useRef(Promise.resolve()), offset = useRef(0);
  const active = useQuery({ queryKey: ["intellect", "active-exam"], queryFn: () => intellect("exams/?active=1") });
  const preflight = useQuery({ queryKey: ["intellect", "exam-preflight", source, selection], queryFn: () => intellect("exams/preflight/", "post", { source, source_id: Number(selection) }), enabled: Boolean(selection) && !exam, staleTime: 0, retry: false });
  const update = useCallback(data => {
    if (data.server_now) offset.current = Date.parse(data.server_now) - Date.now();
    const value = data.status === "active" ? { ...data, answers: { ...data.answers, ...pending.current } } : data;
    current.current = value; setExam(value);
    if (value.status !== "active") pending.current = {};
  }, []);
  const failed = useCallback(failure => {
    if (failure.response?.status === 409 && failure.response.data?.status) update(failure.response.data);
    else setError(errorText(failure));
  }, [update]);
  const flush = useCallback(async () => {
    if (current.current?.status !== "active") return;
    const values = { ...pending.current };
    if (!Object.keys(values).length) return;
    const data = await intellect(`exams/${current.current.id}/answers/`, "patch", { answers: values });
    for (const [key, value] of Object.entries(values)) if (pending.current[key] === value) delete pending.current[key];
    setSaved(new Date(data.saved_at).toLocaleTimeString());
  }, []);
  const save = useCallback(() => { queue.current = queue.current.catch(() => {}).then(flush); return queue.current; }, [flush]);
  const incident = useCallback((type, detail) => {
    if (current.current?.status !== "active") return;
    const id = current.current.id;
    setWarning(detail);
    const payload = { event_id: crypto.randomUUID(), event_type: type, occurred_at: new Date().toISOString(), detail };
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await flush(); } catch (failure) { failed(failure); }
      if (current.current?.status === "active") update(await intellect(`exams/${id}/event/`, "post", payload));
    }).catch(failed);
  }, [flush, failed, update]);
  async function finish() {
    setBusy(true);
    try { await save(); update(await intellect(`exams/${current.current.id}/finish/`, "post", {})); }
    catch (failure) { failed(failure); } finally { setBusy(false); }
  }
  const examId = exam?.id, status = exam?.status, deadline = exam?.deadline;
  useEffect(() => {
    if (status !== "active") { stopCamera(camera.current); camera.current = null; if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); return undefined; }
    const tick = () => setRemaining(Math.max(0, Math.ceil((Date.parse(deadline) - Date.now() - offset.current) / 1000)));
    const refresh = () => {
      queue.current = queue.current.catch(() => {}).then(async () => {
        if (current.current?.status !== "active") return;
        try { await flush(); } catch (failure) { failed(failure); }
        update(await intellect(`exams/${examId}/`));
      }).catch(failed);
    };
    tick(); const clock = setInterval(tick, 1000), poll = setInterval(refresh, 5000);
    return () => { clearInterval(clock); clearInterval(poll); };
  }, [examId, status, deadline, flush, failed, update]);
  useEffect(() => {
    if (status !== "active") return undefined;
    let pointerTimer;
    const hidden = () => { if (document.hidden) incident("visibility_hidden", "Sahifa ko‘rinmas holatga o‘tdi."); };
    const blur = () => incident("window_blur", "Test oynasi fokusini yo‘qotdi.");
    const fullscreen = () => { if (!document.fullscreenElement) incident("fullscreen_exit", "To‘liq ekran rejimidan chiqildi."); };
    const leave = () => { if (current.current?.policy.track_pointer) pointerTimer = setTimeout(() => incident("pointer_leave", "Kursor test oynasidan chiqdi."), current.current.policy.pointer_grace_ms || 1500); };
    const enter = () => clearTimeout(pointerTimer);
    const key = event => {
      if (event.key === "PrintScreen") { event.preventDefault(); incident("screenshot_shortcut", "Brauzer PrintScreen tugmasini bildirdi. Skrinshot olingani tasdiqlanmagan."); }
      if ((event.ctrlKey || event.metaKey) && ["c", "v", "x"].includes(event.key.toLowerCase())) { event.preventDefault(); incident("clipboard", "Brauzer nusxalash yoki joylash tugmasini bildirdi."); }
    };
    document.addEventListener("visibilitychange", hidden); window.addEventListener("blur", blur);
    document.addEventListener("fullscreenchange", fullscreen); document.documentElement.addEventListener("mouseleave", leave);
    document.documentElement.addEventListener("mouseenter", enter); document.addEventListener("keydown", key);
    return () => { clearTimeout(pointerTimer); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("blur", blur); document.removeEventListener("fullscreenchange", fullscreen); document.documentElement.removeEventListener("mouseleave", leave); document.documentElement.removeEventListener("mouseenter", enter); document.removeEventListener("keydown", key); };
  }, [status, incident]);
  useEffect(() => () => { stopCamera(camera.current); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }, []);
  async function start(existing) {
    setBusy(true); setError(""); let acquired = null;
    try {
      const face = existing?.face_verification || preflight.data?.face_verification;
      if (face?.requires_face_verification) await faceEntry.verify(face);
      const ready = existing ? await intellect(`exams/${existing.id}/resume/`, "post", {}) : await intellect("exams/preflight/", "post", { source, source_id: Number(selection) });
      const needsCamera = existing ? ready.camera?.enabled && ready.camera.consent_active && ready.status === "active" : ready.policy.camera_enabled;
      if (needsCamera) {
        if (!existing && (!cameraConsent || (ready.policy.store_camera_frames && !frameConsent))) throw new Error("Kamera va kadr saqlash uchun ko‘rsatilgan roziliklarni belgilang.");
        acquired = await requestExamCamera();
      }
      const data = existing ? ready : await intellect("exams/", "post", { source, source_id: Number(selection), consent, camera_consent: cameraConsent, frame_storage_consent: frameConsent, camera_permission_granted: Boolean(acquired) });
      if (data.status === "active") {
        try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.(); }
        catch { setWarning("Brauzer to‘liq ekran uchun qayta bosishni talab qildi. «To‘liq ekran» tugmasidan foydalaning."); }
      }
      if (acquired && data.status === "active" && data.camera?.consent_active) { camera.current = acquired; setStream(acquired); acquired = null; }
      update(data);
    } catch (failure) { if (failure.code !== "FACE_ID_CANCELLED") setError(failure.name === "NotAllowedError" ? "Kamera ruxsati berilmadi. Nazoratli test boshlanmadi." : errorText(failure)); }
    finally { stopCamera(acquired); setBusy(false); }
  }
  async function revoke() {
    stopCamera(camera.current); camera.current = null; setStream(null);
    update(await intellect(`exams/${current.current.id}/camera-revoke/`, "post", {}));
  }
  const offered = rows(active.data).find(item => item.status === "active");
  const choices = source === "section" ? catalog?.quizzes : catalog?.category_quizzes;
  const policy = preflight.data?.policy;
  const cameraReady = !policy?.camera_enabled || (cameraConsent && (!policy.store_camera_frames || frameConsent) && preflight.data?.camera_model.available);
  return <section className="mx-auto max-w-5xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-white md:p-8">
    {faceEntry.dialog}
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">Himoyalangan test</h2><Link to="/intellect/exams" className="text-blue-600">Testlar</Link></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {!exam ? <div className="space-y-4">
      <p>Vaqt serverda belgilanadi. Javoblar avtomatik saqlanadi. Bitta hisob uchun bitta faol testga ruxsat beriladi.</p>
      <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-200">Har safar testni boshlash yoki davom ettirishdan oldin FaceID tasdiqlash talab qilinadi.</p>
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{proctorLimitations} Mavjud bo‘lmagan skrinshot yaratilmaydi.</p>
      {offered && <div className="space-y-2 rounded-xl border p-4"><p>Saqlangan sessiya: {offered.context?.test_name || offered.id}</p>{offered.camera?.enabled && offered.camera.consent_active && <p className="text-sm">Bu sessiyada kamera roziligi mavjud. Davom ettirishda brauzer ruxsati yana so‘raladi.</p>}<button disabled={busy} onClick={() => void start(offered)} className="rounded-xl bg-blue-600 px-5 py-3 text-white">Saqlangan testni davom ettirish</button></div>}
      {!suppliedId && <div className="grid gap-3 md:grid-cols-2"><select aria-label="Test turi" value={source} onChange={e => { setSource(e.target.value); setSelection(""); setCameraConsent(false); setFrameConsent(false); }} className="rounded-lg border bg-transparent p-3"><option value="section">Mavzu testi</option><option value="category">Umumiy test</option></select><select required aria-label="Test" value={selection} onChange={e => { setSelection(e.target.value); setCameraConsent(false); setFrameConsent(false); }} className="rounded-lg border bg-transparent p-3"><option value="">Testni tanlang</option>{choices?.map(item => <option key={item.id} value={item.id}>{item.title || item.section__title}</option>)}</select></div>}
      {selection && preflight.isPending && <p role="status">Autentifikatsiya va testga ruxsat serverda tekshirilmoqda…</p>}
      {preflight.isError && <p role="alert" className="text-red-600">{errorText(preflight.error)} <button onClick={() => void preflight.refetch()} className="underline">Qayta tekshirish</button></p>}
      {policy && <p className="text-sm text-slate-500">{policy.mode === "ordinary" ? "Oddiy test. Doimiy kamera ishlamaydi." : "Nazoratli test."} {policy.strict ? "Strict rejim: vakolatli inson tasdiqlagan qoidabuzarlik sessiyani to‘xtatadi va 0 ball belgilaydi." : "Hodisalar inson tekshiruvi uchun qayd etiladi."}</p>}
      <label className="flex gap-3"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Nazorat qoidalari bilan tanishdim va hodisalar qayd etilishiga roziman.</label>
      {policy?.camera_enabled && <div className="space-y-3 rounded-xl border border-teal-200 p-4"><p className="text-sm">Lokal YuNet modeli yuzlarni sanaydi. Kadr brauzerdan keladi; shaxs va jonlilik tasdiqlanmaydi. Noaniq AI taxmini avtomatik 0 ball bermaydi.</p><label className="flex gap-3"><input type="checkbox" checked={cameraConsent} onChange={e => setCameraConsent(e.target.checked)} /> Kamera tekshiruviga roziman. Brauzerda ham ruxsat beraman.</label>{policy.store_camera_frames ? <label className="flex gap-3"><input type="checkbox" checked={frameConsent} onChange={e => setFrameConsent(e.target.checked)} /> Signalga tegishli kadrni himoyalangan omborda {policy.evidence_retention_hours} soatgacha saqlashga roziman. Faqat vakolatli tekshiruvchi ko‘radi.</label> : <p className="text-xs text-slate-500">Kadrlar saqlanmaydi. Model natijasi, versiyasi va tekshiruv vaqti qayd etiladi.</p>}{!preflight.data?.camera_model.available && <p role="alert" className="text-red-600">Kamera modeli tayyor emas. Administrator tekshirishi kerak.</p>}</div>}
      <button disabled={busy || !consent || !selection || !preflight.isSuccess || !cameraReady} onClick={() => void start()} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-40">{busy ? "Ochilmoqda…" : "To‘liq ekranda boshlash"}</button>
      {active.isError && <p className="text-red-600">Saqlangan sessiyani yuklab bo‘lmadi. <button onClick={() => void active.refetch()}>Qayta urinish</button></p>}
    </div> : exam.status !== "active" ? <div className="space-y-3"><p className="text-xl font-semibold">Natija: {exam.result?.percent ?? "—"}%</p><p>{exam.result?.correct_answers} / {exam.result?.total_questions} to‘g‘ri javob. Holat: {sessionLabels[exam.status] || exam.status}</p>{exam.result?.score_policy === "zero_confirmed_violation" && <p className="rounded-xl bg-red-50 p-3 text-red-800">Vakolatli tekshiruvchi tasdiqlagan qoidabuzarlik sababli 0 ball qo‘llangan. Saqlangan javoblar natijasi: {exam.result.raw_percent}%.</p>}{exam.termination_reason && <p>Sessiya serverda yakunlangan. Qaror kontekstini vakolatli tekshiruvchi ko‘ra oladi.</p>}<button className="rounded-lg border p-3" onClick={() => { setExam(null); current.current = null; pending.current = {}; setStream(null); setError(""); setWarning(""); void active.refetch(); }}>Testlar ro‘yxatiga qaytish</button></div> : <>
      <div className="sticky top-0 z-10 flex flex-wrap justify-between gap-3 rounded-xl bg-slate-100 p-4 dark:bg-slate-800"><b>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</b><span className="text-sm">{saved ? `Saqlandi: ${saved}` : "Javobni tanlang"}</span><span className="text-sm">{exam.policy.strict ? "Strict: tasdiqlangan qarorda 0 ball" : "Hodisalar tekshiruv uchun qayd etiladi"}</span><button onClick={() => document.documentElement.requestFullscreen?.().catch(failed)}>To‘liq ekran</button></div>
      {warning && <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900">{warning} Xabar yakuniy qoidabuzarlik xulosasi emas.</p>}
      {exam.camera?.enabled && exam.camera.consent_active ? stream ? <ControlledCamera exam={exam} stream={stream} onRevoke={revoke} onIncident={incident} /> : <p role="alert" className="text-amber-700">Kamera oqimi yo‘q. Sessiyani qayta ochib brauzer ruxsatini tekshiring. <button className="underline" onClick={() => void revoke().catch(failed)}>Kamera roziligini qaytarish</button></p> : exam.camera?.enabled && <p className="text-sm text-slate-500">Kamera roziligi qaytarib olingan. Kamera o‘chiq; avvalgi kadrlar o‘chirilgan. Bu serverda qayd etilgan.</p>}
      {exam.questions.map((q, index) => <fieldset key={q.id} className="space-y-3 rounded-xl border border-slate-200 p-5 dark:border-slate-700"><legend className="px-2 font-semibold">{index + 1}. {q.question}</legend>{q.options.map(option => <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${exam.answers[String(q.id)] === option.value ? "border-blue-500 bg-blue-50 dark:bg-blue-950" : "border-slate-200 dark:border-slate-700"}`}><input type="radio" name={`q-${q.id}`} checked={exam.answers[String(q.id)] === option.value} onChange={() => { pending.current[String(q.id)] = option.value; update({ ...current.current, answers: { ...current.current.answers, [q.id]: option.value } }); void save().catch(failed); }} />{option.text}</label>)}</fieldset>)}
      <button disabled={busy} onClick={() => void finish()} className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Yakunlanmoqda…" : "Javoblarni saqlash va yakunlash"}</button>
    </>}
  </section>;
}
