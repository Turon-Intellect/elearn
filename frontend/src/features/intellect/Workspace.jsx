import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from "recharts";
import { getStoredUser } from "../../utils/auth/currentUser.js";
import { saveStoredTokens } from "../../services/tokenStorage.js";
import { intellect, rows, errorText, downloadMaterial } from "./api.js";
import { performCeremony } from "./webauthn.js";
import ProtectedExam from "./ProtectedExam.jsx";
import LocalLibrary from "./LocalLibrary.jsx";
import Proctor from "./ProctorPage.jsx";
import { materialKinds, materialConfig, formatFileSize, safeMaterialLink, validateMaterialInput } from "../../utils/materialFiles.js";

const inputClass = "w-full rounded-xl border border-slate-300 bg-transparent p-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700";
const buttonClass = "rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40";
const panelClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:p-6";
const date = value => value ? new Date(value).toLocaleString("uz-UZ") : "—";
const option = (value, label) => ({ value, label });
const ids = (items, label = "title") => (items || []).map(item => option(item.id, item[label] || item.username || item.name || String(item.id)));
const useData = path => useQuery({ queryKey: ["intellect", path], queryFn: () => intellect(path) });

function State({ query, children }) {
  if (query.isPending) return <p role="status" className="animate-pulse p-6 text-slate-500">Ma’lumotlar yuklanmoqda…</p>;
  if (query.isError) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{errorText(query.error)} <button onClick={() => query.refetch()} className="underline">Qayta urinish</button></div>;
  return children;
}
function Metrics({ items }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map(([label, value]) => <div key={label} className={panelClass}><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value ?? "—"}</p></div>)}</div>;
}
function Field({ field, initial }) {
  const value = initial?.[field.name] ?? field.default ?? (field.type === "checkbox" ? false : "");
  const shared = { name: field.name, required: field.required, className: inputClass, onChange: field.onChange };
  return <label className={`grid gap-1.5 text-sm font-medium ${field.wide ? "md:col-span-2" : ""}`}>
    {field.label}
    {field.type === "textarea" || field.type === "json" || field.type === "lines" ? <textarea {...shared} rows={4} defaultValue={field.type === "json" && typeof value !== "string" ? JSON.stringify(value, null, 2) : field.type === "lines" && Array.isArray(value) ? value.join("\n") : value} /> :
      field.options ? <select {...shared} multiple={field.multiple} defaultValue={field.multiple ? (value || []).map(String) : String(value ?? "")}><option disabled={field.multiple} value="">Tanlang</option>{field.options.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select> :
      field.type === "checkbox" ? <input name={field.name} type="checkbox" defaultChecked={Boolean(value)} className="h-5 w-5 accent-blue-600" /> :
      <input {...shared} type={field.type || "text"} min={field.min} max={field.max} accept={field.accept} autoComplete={field.type === "password" ? "current-password" : undefined} defaultValue={field.type === "file" ? undefined : field.type === "datetime-local" && value ? String(value).slice(0, 16) : value} />}
    {field.help && <span className="text-xs font-normal text-slate-500">{field.help}</span>}
  </label>;
}
function Editor({ fields, initial, onSave, onCancel, submitLabel = "Saqlash" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [materialKind, setMaterialKind] = useState(initial?.kind || "lecture");
  const materialFile = fields.find(field => field.materialFile);
  async function submit(event) {
    event.preventDefault(); setError(""); setBusy(true);
    const raw = new FormData(event.currentTarget);
    const data = {};
    try {
      for (const field of fields) {
        let value = field.multiple ? raw.getAll(field.name).filter(Boolean).map(Number) : raw.get(field.name);
        if (field.type === "file") { if (value?.size) data[field.name] = value; continue; }
        if (field.type === "checkbox") value = raw.has(field.name);
        else if (field.type === "json") value = value ? JSON.parse(value) : {};
        else if (field.type === "lines") value = String(value || "").split("\n").map(line => line.trim()).filter(Boolean);
        else if (field.type === "datetime-local") value = value ? new Date(value).toISOString() : null;
        else if (field.numeric) value = value ? Number(value) : null;
        if (value !== "" || field.required || field.allowBlank || field.type === "textarea") data[field.name] = value;
      }
      if (materialFile) validateMaterialInput({ ...data, existingFile: Boolean(initial?.file_name) }, materialFile.uploadPolicy);
      let payload = data;
      if (Object.values(data).some(value => value instanceof File)) {
        payload = new FormData();
        for (const [key, value] of Object.entries(data)) {
          if (Array.isArray(value)) { for (const item of value) payload.append(key, item); }
          else if (value !== null) payload.append(key, typeof value === "boolean" ? String(value) : value);
        }
      }
      await onSave(payload);
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">{fields.map(field => {
    const config = materialFile ? materialConfig(materialKind, materialFile.uploadPolicy) : null;
    const adjusted = field.materialFile ? { ...field, accept: config.extensions.join(","), help: `${formatFileSize(config.max_bytes)} gacha. ${config.extensions.join(", ")}.` } : materialFile && field.name === "kind" ? { ...field, onChange: event => setMaterialKind(event.target.value) } : field;
    return <Field key={field.name} field={adjusted} initial={initial} />;
  })}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 md:col-span-2">{error}</p>}
    <div className="flex gap-3 md:col-span-2"><button disabled={busy} className={buttonClass}>{busy ? "Bajarilmoqda…" : submitLabel}</button>{onCancel && <button type="button" onClick={onCancel} className="rounded-xl border px-4 py-2">Bekor qilish</button>}</div>
  </form>;
}
function Manager({ endpoint, title, fields, canWrite = false, render, editInitial, extraActions }) {
  const [page, setPage] = useState(1);
  const query = useData(`${endpoint}/?page=${page}`);
  const client = useQueryClient();
  const [editor, setEditor] = useState(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["intellect"] });
  async function remove(item) {
    if (!window.confirm(`“${item.title || item.id}” o‘chirilsinmi?`)) return;
    try { await intellect(`${endpoint}/${item.id}/`, "delete"); await refresh(); toast.success("O‘chirildi."); }
    catch (failure) { toast.error(errorText(failure)); }
  }
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2>{canWrite && <button className={buttonClass} onClick={() => setEditor({})}>Yangi qo‘shish</button>}</div>
    {editor && <div className={panelClass}><h3 className="mb-4 font-semibold">{editor.id ? "Tahrirlash" : "Yaratish"}</h3><Editor key={editor.id || "new"} fields={fields} initial={editInitial ? editInitial(editor) : editor} onCancel={() => setEditor(null)} onSave={async data => { await intellect(`${endpoint}/${editor.id ? `${editor.id}/` : ""}`, editor.id ? "patch" : "post", data); setEditor(null); await refresh(); toast.success("Saqlandi."); }} /></div>}
    <State query={query}><div className="grid gap-4">{rows(query.data).length === 0 && <p className={panelClass}>Hozircha ma’lumot yo‘q.</p>}{rows(query.data).map(item => <article key={item.id} className={panelClass}>
      {render ? render(item) : <><h3 className="font-semibold">{item.title || `#${item.id}`}</h3>{item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{item.description}</p>}</>}
      <div className="mt-4 flex flex-wrap gap-4 text-sm">{canWrite && <><button className="font-semibold text-blue-600" onClick={() => setEditor(item)}>Tahrirlash</button><button className="text-red-600" onClick={() => remove(item)}>O‘chirish</button></>}{extraActions?.(item, refresh)}</div>
    </article>)}</div></State>
    {(query.data?.previous || query.data?.next) && <div className="flex items-center gap-4"><button disabled={!query.data?.previous} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Oldingi</button><span>{page}-sahifa</span><button disabled={!query.data?.next} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Keyingi</button></div>}
  </section>;
}
function Plans({ catalog }) {
  const summary = useData("plans/summary/");
  const plans = useData("plans/?page_size=100");
  return <div className="space-y-7"><Metrics items={[["Haftalik bajarilish", `${summary.data?.completion_percent ?? 0}%`], ["Bajarilgan", summary.data?.completed], ["Hafta vazifalari", summary.data?.total], ["Kechikkan", summary.data?.overdue]]} />
    <p className="text-sm text-slate-500">{summary.data?.formula}</p>
    <Manager endpoint="plans" title="Kunlik va haftalik rejalar" canWrite fields={[{ name: "title", label: "Reja nomi", required: true }, { name: "period", label: "Davr", options: [option("daily", "Kunlik"), option("weekly", "Haftalik")], default: "weekly", required: true }, { name: "starts_on", label: "Boshlanish sanasi", type: "date", required: true }, { name: "ends_on", label: "Tugash sanasi", type: "date", required: true }, { name: "course", label: "Kurs", options: ids(catalog.courses), numeric: true }]} render={item => <><h3 className="font-semibold">{item.title}</h3><p className="mt-2 text-sm text-slate-500">{item.starts_on} — {item.ends_on} · {item.completed_count}/{item.task_count} bajarilgan</p></>} />
    <Manager endpoint="tasks" title="Reja vazifalari" canWrite fields={[{ name: "plan", label: "Reja", options: ids(rows(plans.data)), numeric: true, required: true }, { name: "title", label: "Vazifa nomi", required: true }, { name: "description", label: "Tavsif", type: "textarea", wide: true }, { name: "starts_at", label: "Boshlanish", type: "datetime-local", required: true }, { name: "ends_at", label: "Tugash", type: "datetime-local", required: true }, { name: "priority", label: "Muhimlik", options: [option("low", "Past"), option("normal", "Odatiy"), option("high", "Yuqori")], default: "normal" }, { name: "course", label: "Kurs", options: ids(catalog.courses), numeric: true }]} render={item => <><h3 className="font-semibold">{item.completed_at ? "✓ " : item.is_overdue ? "⚠ " : ""}{item.title}</h3><p className="mt-2 text-sm">{item.description}</p><p className="mt-2 text-xs text-slate-500">{date(item.starts_at)} — {date(item.ends_at)} · {item.priority}</p>{item.is_overdue && <p className="mt-2 text-sm text-red-600">Muddati o‘tgan</p>}</>} extraActions={(item, refresh) => <button onClick={async () => { try { await intellect(`tasks/${item.id}/`, "patch", { completed: !item.completed_at }); await refresh(); } catch (failure) { toast.error(errorText(failure)); } }} className="text-emerald-600">{item.completed_at ? "Bajarilmadi deb belgilash" : "Bajarildi deb belgilash"}</button>} />
  </div>;
}
function Analysis({ catalog, role }) {
  const [student, setStudent] = useState("");
  const query = useQuery({ queryKey: ["intellect", "analysis", student], enabled: role === "student" || Boolean(student), queryFn: () => intellect(`analysis/${student ? `?student=${student}` : ""}`) });
  const data = query.data;
  return <div className="space-y-5">{role !== "student" && <select aria-label="Kursant" className={inputClass} value={student} onChange={e => setStudent(e.target.value)}><option value="">Kursantni tanlang</option>{catalog.students.map(item => <option key={item.id} value={item.id}>{item.first_name} {item.last_name} ({item.username})</option>)}</select>}{role !== "student" && !student ? <p>Kursantni tanlang.</p> : <State query={query}>{data && <>
    <p className="rounded-xl bg-indigo-50 p-4 text-sm text-indigo-900">{data.mode}. {data.detail}</p><Metrics items={[["O‘zlashtirish", data.overall == null ? "—" : `${data.overall}%`], ["Test urinishlari", data.attempt_count], ["Trend", data.trend == null ? "Yetarli emas" : `${data.trend}%`], ["Ko‘rilgan darslar", data.activity.completed_videos]]} />
    <p className="text-sm text-slate-500">{data.formula}</p>
    <div className={panelClass}><h3 className="mb-4 font-semibold">Natijalar dinamikasi</h3>{data.history.length ? <div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.history}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={value => new Date(value).toLocaleDateString()} /><YAxis domain={[0, 100]} /><Tooltip /><Line dataKey="score" name="Natija %" stroke="#2563eb" /></LineChart></ResponsiveContainer></div> : <p>Hozircha test natijasi yo‘q.</p>}</div>
    <div className="grid gap-4 md:grid-cols-3">{[["strong", "Kuchli mavzular"], ["weak", "Zaif mavzular"], ["review", "Takrorlash"]].map(([state, title]) => <div key={state} className={panelClass}><h3 className="mb-3 font-semibold">{title}</h3>{data.topics.filter(topic => topic.state === state).map(topic => <p key={topic.id} className="py-2 text-sm">{topic.title} <b>{topic.score}%</b></p>)}{!data.topics.some(topic => topic.state === state) && <p className="text-sm text-slate-500">Ma’lumot yo‘q.</p>}</div>)}</div>
    <section className="space-y-3"><h3 className="text-xl font-bold">Individual o‘quv yo‘nalishi</h3>{data.recommendations.length ? data.recommendations.map((item, i) => <Link key={`${item.kind}-${item.id}`} to={item.url} className={`${panelClass} block hover:border-blue-400`}><span className="text-xs font-bold text-blue-600">{i + 1}. {item.kind}</span><h4 className="mt-1 font-semibold">{item.title}</h4><p className="mt-2 text-sm text-slate-500">{item.reason}</p></Link>) : <p className={panelClass}>Natija va ochiq materiallar asosida tavsiyalar shu yerda paydo bo‘ladi.</p>}</section>
  </>}</State>}</div>;
}
function Materials({ catalog, canWrite }) {
  const policy = useData("materials/upload-policy/");
  const fields = [
    { name: "title", label: "Sarlavha", required: true },
    { name: "video", label: "Dars / mavzu", options: ids(catalog.lessons), numeric: true, required: true },
    { name: "kind", label: "Material turi", options: materialKinds.map(([value, label]) => option(value, label)), default: "lecture" },
    { name: "status", label: "Nashr holati", options: [option("draft", "Qoralama"), option("published", "Nashr qilish")], default: "draft" },
    { name: "description", label: "Tavsif", type: "textarea" },
    { name: "lecture_text", label: "Ma’ruza matni", type: "textarea" },
    { name: "file", label: "Fayl (ixtiyoriy)", type: "file", materialFile: true, uploadPolicy: policy.data },
    { name: "external_url", label: "Havola (ixtiyoriy)", type: "url", allowBlank: true, help: "Fayl o‘rniga yoki faylga qo‘shimcha http:// yoki https:// havola." },
    { name: "group_ids", label: "Guruh auditoriyasi", multiple: true, options: ids(catalog.groups, "name"), help: "Bo‘sh bo‘lsa kurs auditoriyasi." },
    { name: "student_ids", label: "Alohida kursantlar", multiple: true, options: ids(catalog.students, "username") },
  ];
  return <Manager endpoint="materials" title="Materiallar kutubxonasi" canWrite={canWrite} fields={fields}
    editInitial={item => ({ ...item, group_ids: item.audience?.groups || [], student_ids: item.audience?.students || [] })}
    render={item => <>
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{item.title}</h3><span className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-800">{item.status} · {materialKinds.find(([value]) => value === item.kind)?.[1] || item.kind}</span></div>
      <p className="mt-2 text-xs text-slate-500">{item.course_title} / {item.lesson_title} · {item.author_name} · {date(item.created_at)}</p>
      {item.file_name && <p className="mt-2 text-xs text-slate-500">{item.file_name} {item.file_size ? `· ${formatFileSize(item.file_size)}` : ""}</p>}
      <p className="mt-3 text-sm">{item.description}</p>
      {item.lecture_text && <details className="mt-3"><summary className="cursor-pointer font-medium text-blue-600">Ma’ruza matnini ko‘rish</summary><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{item.lecture_text}</p></details>}
    </>}
    extraActions={item => <>
      {item.download_url && <button className="text-blue-600" onClick={() => void downloadMaterial(item).catch(failure => toast.error(errorText(failure)))}>Faylni yuklab olish</button>}
      {safeMaterialLink(item.external_url) && <a href={safeMaterialLink(item.external_url)} target="_blank" rel="noopener noreferrer" className="text-blue-600">Havolani ochish ↗</a>}
    </>}
  />;
}
function Cases({ catalog, canWrite, role }) {
  const cases = useData("cases/?page_size=100");
  const client = useQueryClient();
  return <div className="space-y-7"><p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">“O‘quv namunasi” belgilangan keyslar mashq uchun. Huquqiy xulosa vakolatli o‘qituvchi tomonidan tekshiriladi.</p>
    <Manager endpoint="cases" title="Huquqiy keyslar" canWrite={canWrite} fields={[{ name: "title", label: "Sarlavha", required: true }, { name: "course", label: "Kurs", options: ids(catalog.courses), numeric: true, required: true }, { name: "section", label: "Mavzu", options: ids(catalog.sections), numeric: true }, { name: "difficulty", label: "Murakkablik", options: [option("easy", "Boshlang‘ich"), option("medium", "O‘rta"), option("hard", "Murakkab")], default: "medium" }, { name: "description", label: "Vaziyat", type: "textarea", required: true }, { name: "questions", label: "Savollar (har biri alohida qatorda)", type: "lines", required: true }, { name: "groups", label: "Guruhlar", options: ids(catalog.groups, "name"), multiple: true }, { name: "students", label: "Kursantlar", options: ids(catalog.students, "username"), multiple: true }, { name: "is_published", label: "Nashr qilish", type: "checkbox" }, { name: "is_demo", label: "O‘quv namunasi", type: "checkbox", default: true }]} render={item => <><h3 className="font-semibold">{item.title} {item.is_demo && <span className="text-xs text-amber-600">O‘quv namunasi</span>}</h3><p className="mt-2 text-sm text-slate-500">{item.course_title} · {item.difficulty}</p><p className="my-3 whitespace-pre-wrap">{item.description}</p><ol className="list-inside list-decimal space-y-2 text-sm">{item.questions.map((q, index) => <li key={index}>{q}</li>)}</ol></>} />
    {role === "student" && <div className={panelClass}><h3 className="mb-4 font-semibold">Keysga javob yuborish</h3><Editor fields={[{ name: "case", label: "Keys", options: ids(rows(cases.data)), numeric: true, required: true }, { name: "answer", label: "Javob va asoslash", type: "textarea", required: true, wide: true }]} onSave={async data => { await intellect("case-submissions/", "post", data); await client.invalidateQueries({ queryKey: ["intellect"] }); toast.success("Javob yuborildi."); }} /></div>}
    <Manager endpoint="case-submissions" title="Keys javoblari va baholash" render={item => <><h3 className="font-semibold">{item.case_title} · {item.student_name}</h3><p className="my-3 whitespace-pre-wrap">{item.answer}</p><p>Baho: {item.grade ?? "Tekshirilmagan"}</p>{item.feedback && <p className="mt-2 text-sm text-emerald-700">{item.feedback}</p>}</>} extraActions={(item, refresh) => canWrite ? <details className="w-full"><summary className="cursor-pointer text-blue-600">Baholash</summary><div className="mt-4"><Editor fields={[{ name: "grade", label: "Baho (%)", type: "number", min: 0, max: 100, numeric: true, required: true }, { name: "feedback", label: "Izoh va tavsiyalar", type: "textarea", required: true }]} initial={item} onSave={async data => { await intellect(`case-submissions/${item.id}/grade/`, "post", data); await refresh(); toast.success("Baholandi."); }} /></div></details> : null} />
  </div>;
}
function Assignments({ catalog, canWrite, role }) {
  const query = useData("assignments/?page_size=100");
  const client = useQueryClient();
  return <div className="space-y-7"><Manager endpoint="assignments" title="O‘quv topshiriqlari" canWrite={canWrite} fields={[{ name: "section", label: "Mavzu", options: ids(catalog.sections), numeric: true, required: true }, { name: "description", label: "Topshiriq matni", type: "textarea", required: true }, { name: "due_at", label: "Topshirish muddati", type: "datetime-local" }, { name: "group_ids", label: "Guruhlar", options: ids(catalog.groups, "name"), multiple: true }, { name: "student_ids", label: "Kursantlar", options: ids(catalog.students, "username"), multiple: true }]} editInitial={item => ({ ...item, group_ids: item.audience?.groups || [], student_ids: item.audience?.students || [] })} render={item => <><p className="whitespace-pre-wrap font-medium">{item.description}</p><p className="mt-3 text-sm text-slate-500">Muddati: {date(item.due_at)}</p></>} />
    {role === "student" && <div className={panelClass}><h3 className="mb-4 font-semibold">Topshiriqqa javob</h3><Editor fields={[{ name: "missiya", label: "Topshiriq", options: rows(query.data).map(item => option(item.id, (item.description || `#${item.id}`).slice(0, 100))), numeric: true, required: true }, { name: "description", label: "Javob matni", type: "textarea", required: true }]} onSave={async data => { await intellect("work/", "post", data); await client.invalidateQueries({ queryKey: ["intellect"] }); toast.success("Javob yuborildi."); }} /></div>}
    <Manager endpoint="work" title="Topshirilgan ishlar" render={item => <><h3 className="font-semibold">{item.user_name} · #{item.missiya}</h3><p className="my-3 whitespace-pre-wrap">{item.description}</p><p className="text-sm">{item.is_approved ? `Baholandi: ${item.score}%` : "Tekshirish kutilmoqda"}</p></>} extraActions={(item, refresh) => canWrite ? <details className="w-full"><summary className="cursor-pointer text-blue-600">Baholash</summary><Editor fields={[{ name: "score", label: "Baho (%)", type: "number", min: 0, max: 100, numeric: true, required: true }]} onSave={async data => { await intellect(`work/${item.id}/grade/`, "post", data); await refresh(); }} /></details> : null} />
  </div>;
}
function Monitoring({ catalog }) {
  const [filters, setFilters] = useState({});
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const query = useData(`monitoring/?${params}`);
  const data = query.data;
  return <div className="space-y-5"><div className={`${panelClass} grid gap-3 sm:grid-cols-2 lg:grid-cols-6`}>{[["group", "Guruh", catalog.groups], ["course", "Kurs", catalog.courses], ["student", "Kursant", catalog.students]].map(([key, label, items]) => <label key={key} className="text-xs">{label}<select className={`${inputClass} mt-1`} value={filters[key] || ""} onChange={e => setFilters({ ...filters, [key]: e.target.value })}><option value="">Barchasi</option>{items.map(item => <option key={item.id} value={item.id}>{item.title || item.name || item.username}</option>)}</select></label>)}{["from", "to"].map(key => <label key={key} className="text-xs">{key === "from" ? "Boshlanish" : "Tugash"}<input type="date" value={filters[key] || ""} onChange={e => setFilters({ ...filters, [key]: e.target.value })} className={`${inputClass} mt-1`} /></label>)}</div>
    <State query={query}>{data && <><Metrics items={[["Kursantlar", data.learners], ["O‘rtacha natija", data.mean == null ? "—" : `${data.mean}%`], ["Test urinishlari", data.tests], ["Nazorat hodisalari", data.proctor_events], ["Topshirilgan ishlar", data.submissions], ["Tasdiqlangan ishlar", data.approved], ["Kechikkan topshiriqlar", data.late_assignments], ["Ko‘rilgan darslar", data.activity]]} /><p className="text-sm text-slate-500">{data.formula}</p>
    <div className={panelClass}><h3 className="mb-4 font-semibold">Mavzular bo‘yicha natijalar</h3>{data.topics.length ? <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.topics}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="quiz__section__title" /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="mean" name="O‘rtacha %" fill="#4f46e5" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p>Filtr bo‘yicha natija yo‘q.</p>}</div>
    <div className={`${panelClass} overflow-auto`}><table className="w-full text-left text-sm"><caption className="mb-4 text-left font-semibold">Kursantlar (dastlabki {data.row_limit} qator)</caption><thead><tr><th className="p-3">Kursant</th><th>Guruh</th><th>Urinishlar</th><th>O‘rtacha</th></tr></thead><tbody>{data.rows.map(item => <tr key={item.id} className="border-t border-slate-100 dark:border-slate-800"><td className="p-3">{item.name}</td><td>{item.group || "—"}</td><td>{item.tests}</td><td>{item.mean == null ? "—" : `${Number(item.mean).toFixed(1)}%`}</td></tr>)}</tbody></table></div></>}</State>
  </div>;
}
function Security({ role }) {
  const query = useData("security/");
  const resets = useQuery({ queryKey: ["intellect", "device-resets"], enabled: role === "admin", queryFn: () => intellect("device-resets/") });
  const [busy, setBusy] = useState(false);
  return <div className="space-y-5"><div className={panelClass}><h2 className="text-xl font-bold">Qurilma va biometrik tasdiqlash</h2><p className="my-3 text-sm text-slate-500">WebAuthn PIN, yuz yoki barmoq izi bilan lokal tasdiqlaydi. Server biometrik tasvir olmaydi. Sinxron passkey bir jismoniy qurilmani kafolatlamaydi; qat’iy siyosat sinxronlanadigan kalitlarni rad etadi.</p><State query={query}><p className="mb-4 font-medium">{query.data?.registered ? `Bog‘langan: ${query.data.name}${query.data.backup_eligible ? " (sinxron passkey)" : " (sinxronlanmaydigan kalit)"}` : "Autentifikator bog‘lanmagan"}</p>{!query.data?.registered && <Editor fields={[{ name: "password", label: "Joriy parol", type: "password", required: true }]} submitLabel={busy ? "Tasdiqlash kutilmoqda…" : "Autentifikatorni bog‘lash"} onSave={async data => { setBusy(true); try { const challenge = await intellect("auth/register/options/", "post", data); const tokens = await performCeremony(challenge); saveStoredTokens(tokens); await query.refetch(); toast.success("Autentifikator bog‘landi."); } finally { setBusy(false); } }} />}</State></div>
    <div className={panelClass}><h3 className="mb-4 font-semibold">Qurilmani almashtirish so‘rovi</h3><Editor fields={[{ name: "reason", label: "Sabab (kamida 10 belgi)", type: "textarea", required: true }]} onSave={async data => { await intellect("device-resets/", "post", data); await query.refetch(); toast.success("So‘rov yuborildi."); }} /><div className="mt-4 space-y-2">{query.data?.resets.map(item => <p key={item.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{item.reason} · {item.status} · {item.review_note}</p>)}</div></div>
    {role === "admin" && <section className="space-y-4"><h3 className="text-xl font-bold">Admin: qurilma almashtirish tasdiqlari</h3><State query={resets}>{rows(resets.data).length === 0 && <p className={panelClass}>Kutilayotgan so‘rov yo‘q.</p>}{rows(resets.data).map(item => <div key={item.id} className={panelClass}><h4 className="mb-2 font-semibold">{item.user__username}</h4><p className="mb-4">{item.reason}</p><Editor fields={[{ name: "decision", label: "Qaror", options: [option("approved", "Tasdiqlash va eski sessiyalarni bekor qilish"), option("denied", "Rad etish")], required: true }, { name: "note", label: "Shaxsni tekshirish izohi", type: "textarea", required: true }]} onSave={async data => { await intellect(`device-resets/${item.id}/review/`, "post", data); await resets.refetch(); toast.success("Qaror saqlandi."); }} /></div>)}</State></section>}
  </div>;
}
function Notifications() {
  return <Manager endpoint="notifications" title="Bildirishnomalar" render={item => <><h3 className="font-semibold">{!item.read_at && "● "}{item.title}</h3><p className="mt-2 text-sm">{item.body}</p><p className="mt-2 text-xs text-slate-500">{date(item.created_at)}</p></>} extraActions={(item, refresh) => <><Link to={item.url || "/intellect"} className="text-blue-600">Ochish</Link>{!item.read_at && <button onClick={async () => { await intellect(`notifications/${item.id}/read/`, "post", {}); await refresh(); }} className="text-slate-500">O‘qildi</button>}</>} />;
}
function Audiences({ catalog }) {
  return <Manager endpoint="audiences" title="Kurs auditoriyasi va test siyosati" canWrite fields={[{ name: "course", label: "Kurs", options: ids(catalog.courses), numeric: true, required: true }, { name: "groups", label: "Guruhlar", multiple: true, options: ids(catalog.groups, "name") }, { name: "students", label: "Kursantlar", multiple: true, options: ids(catalog.students, "username") }, { name: "security_policy", label: "Test siyosati (JSON)", type: "json", wide: true, default: { strict: false, warning_limit: 3, track_pointer: true, pointer_grace_ms: 1500, shuffle_options: true }, help: "Strict rejimda faqat vakolatli inson tasdiqlagan qoidabuzarlik 0 ballga sabab bo‘ladi. Kamera oddiy rejimda o‘chiq. Qulay sozlash: Proktoring tekshiruvi → Kurs uchun nazorat siyosati." }]} render={item => <><h3 className="font-semibold">{catalog.courses.find(course => course.id === item.course)?.title || `Kurs #${item.course}`}</h3><p className="mt-2 text-sm">Guruhlar: {item.groups.length} · Alohida kursantlar: {item.students.length}</p><pre className="mt-3 overflow-auto rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">{JSON.stringify(item.security_policy, null, 2)}</pre></>} />;
}

export default function Workspace() {
  const role = getStoredUser()?.role;
  const { tab: routeTab, eventId, sessionId } = useParams();
  const tab = eventId || sessionId ? "proctor" : routeTab || (role === "student" ? "plans" : "monitoring");
  const query = useData("catalog/");
  const catalog = query.data;
  const canWrite = role === "teacher" || role === "admin";
  const tabs = [
    ...(role === "student" ? [["plans", "Smart reja"], ["analysis", "Bilim va tavsiyalar"]] : [["monitoring", "Monitoring"], ["analysis", "Bilim tahlili"]]),
    ...(role !== "leader" ? [["library", "Mavjud video va testlar"], ["materials", "Materiallar"], ["assignments", "Topshiriqlar"], ["cases", "Huquqiy keyslar"], ["exams", "Himoyalangan test"]] : []),
    ...(canWrite ? [["proctor", "Proktoring tekshiruvi"]] : []),
    ["security", "Qurilma va biometrika"], ["notifications", "Bildirishnomalar"],
    ...(role === "admin" ? [["audiences", "Auditoriya va siyosat"], ["audit", "Audit"]] : []),
  ];
  const allowed = tabs.some(([key]) => key === tab);
  return <main className="app-shell app-shell-gutter space-y-6 py-7 text-slate-900 dark:text-slate-100"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">E-Learning Intellekt</p><h1 className="mt-2 text-3xl font-bold">{tabs.find(([key]) => key === tab)?.[1] || "Ish maydoni"}</h1></div><span className="rounded-full border px-4 py-2 text-sm">{role === "student" ? "Kursant" : role === "teacher" ? "O‘qituvchi" : role === "leader" ? "Rahbar" : "Administrator"}</span></div>
    <nav className="flex flex-wrap gap-2" aria-label="Intellekt bo‘limlari">{tabs.map(([key, label]) => <Link key={key} to={`/intellect/${key}`} className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${tab === key ? "bg-blue-600 text-white shadow-sm" : "border border-slate-200 bg-white text-slate-600 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}>{label}</Link>)}</nav>
    <State query={query}>{catalog && (allowed ? <>
      {tab === "library" && <LocalLibrary />}{tab === "plans" && <Plans catalog={catalog} />}{tab === "analysis" && <Analysis catalog={catalog} role={role} />}
      {tab === "materials" && <Materials catalog={catalog} canWrite={canWrite} />}{tab === "cases" && <Cases catalog={catalog} canWrite={canWrite} role={role} />}
      {tab === "assignments" && <Assignments catalog={catalog} canWrite={canWrite} role={role} />}{tab === "monitoring" && <Monitoring catalog={catalog} />}
      {tab === "exams" && <ProtectedExam catalog={catalog} />}{tab === "proctor" && <Proctor catalog={catalog} />}{tab === "security" && <Security role={role} />}
      {tab === "notifications" && <Notifications />}{tab === "audiences" && <Audiences catalog={catalog} />}
      {tab === "audit" && <Manager endpoint="audit" title="Audit jurnali" render={item => <><h3 className="font-semibold">{item.action}</h3><p className="mt-2 text-xs text-slate-500">{date(item.created_at)} · {item.actor_name || `Foydalanuvchi #${item.actor || "—"}`} · {item.object_type} #{item.object_id}</p><pre className="mt-3 overflow-auto text-xs">{JSON.stringify(item.metadata, null, 2)}</pre></>} />}
    </> : <p className={panelClass}>Bu bo‘lim rolingiz uchun mavjud emas.</p>)}</State>
  </main>;
}
