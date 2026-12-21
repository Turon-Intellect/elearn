import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useDebouncedValue } from "../../../../../Hooks/useDebouncedValue";
import { intellect, rows } from "../../../../../features/intellect/api.js";
import MaterialPreview from "../../../../../features/materials/MaterialPreview.jsx";
import { downloadMaterialFile } from "../../../../../services/materialDownloads.js";
import { apiErrorText } from "../../../../../utils/apiErrors.js";
import { formatFileSize, materialKinds, safeMaterialLink } from "../../../../../utils/materialFiles.js";
import { materialPreviewKind } from "../../../../../utils/materialPreview.js";

const date = value => value ? new Date(value).toLocaleString("uz-UZ", {
  timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short",
}) : "Muddat belgilanmagan";

export default function ProfileInbox({ userId, kind }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(null);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const materials = kind === "materials";
  const query = useQuery({
    queryKey: ["profileInbox", userId, kind, page, debouncedSearch],
    enabled: Boolean(userId),
    queryFn: () => intellect(`${materials ? "materials" : "assignments"}/?${new URLSearchParams({
      page: String(page), page_size: "12", ...(debouncedSearch ? { search: debouncedSearch } : {}),
    })}`),
  });
  const items = rows(query.data);

  return <section className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-xl font-semibold text-slate-950 dark:text-white">{materials ? "Sizga yuborilgan materiallar" : "Sizga yuborilgan vazifalar"}</h3><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{materials ? "O‘qituvchi sizga yoki guruhingizga ochgan o‘quv materiallari." : "Sizga yoki guruhingizga biriktirilgan topshiriqlar, muddatlar va topshirish holati."}</p></div>
      <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-700">Yangilash</button>
    </div>
    <input aria-label={materials ? "Materiallarni qidirish" : "Vazifalarni qidirish"} placeholder={materials ? "Material nomini kiriting" : "Vazifa yoki kurs nomini kiriting"} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} className="w-full rounded-xl border border-slate-200 bg-transparent px-4 py-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700" />
    {query.isPending ? <p role="status" className="py-10 text-center text-slate-500">Yuklanmoqda…</p> : query.isError ? <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{apiErrorText(query.error)}</div> : !items.length ? <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-slate-700">{search.trim() ? "Qidiruv bo‘yicha natija topilmadi." : materials ? "Hozircha sizga yuborilgan material yo‘q." : "Hozircha sizga yuborilgan vazifa yo‘q."}</p> : <>
      <p className="text-sm text-slate-500">Jami: {query.data?.count ?? items.length} ta</p>
      <div className="grid gap-4 lg:grid-cols-2">{items.map(item => {
        const overdue = item.is_overdue;
        const link = safeMaterialLink(item.external_url);
        return <article key={item.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-start justify-between gap-2"><h4 className="font-semibold text-slate-950 dark:text-white">{materials ? item.title : item.section_title || `Vazifa #${item.id}`}</h4><span className={`rounded-full px-3 py-1 text-xs font-semibold ${overdue ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-200"}`}>{materials ? materialKinds.find(([value]) => value === item.kind)?.[1] || item.kind : item.submission?.is_approved ? `Baholandi: ${item.submission.score}%` : item.submission ? "Tekshirish kutilmoqda" : overdue ? "Muddati o‘tgan" : "Topshirilmagan"}</span></div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{[item.course_title, materials ? item.lesson_title : null, item.author_name].filter(Boolean).join(" · ")}</p>
          {item.description && <p className="whitespace-pre-wrap break-words text-sm leading-6">{item.description}</p>}
          {!materials && <p className={`text-sm ${overdue ? "text-red-600 dark:text-red-300" : "text-slate-500"}`}>Topshirish muddati: {date(item.due_at)}</p>}
          {materials && item.file_name && <p className="break-all text-xs text-slate-500">{item.file_name}{item.file_size ? ` · ${formatFileSize(item.file_size)}` : ""}</p>}
          {materials && item.lecture_text && <details className="text-sm"><summary className="cursor-pointer font-semibold text-blue-600 dark:text-blue-300">Ma’ruza matnini ko‘rish</summary><p className="mt-3 whitespace-pre-wrap leading-7">{item.lecture_text}</p></details>}
          <div className="mt-auto flex flex-wrap gap-3 pt-2 text-sm font-semibold text-blue-600 dark:text-blue-300">
            {materials ? <>
              {materialPreviewKind(item) && <button type="button" onClick={() => setPreview(item)}>Ko‘rish</button>}
              {item.download_url && <button type="button" onClick={() => void downloadMaterialFile(item).catch(failure => toast.error(apiErrorText(failure)))}>Yuklab olish</button>}
              {link && <a href={link} target="_blank" rel="noopener noreferrer">Havolani ochish ↗</a>}
            </> : <><Link to={item.course_url}>Darsga o‘tish</Link><Link to="/intellect/assignments">{item.submission ? "Yuborilgan javobni ko‘rish" : "Javob yuborish"}</Link></>}
          </div>
        </article>;
      })}</div>
      {(query.data?.previous || query.data?.next) && <nav aria-label="Sahifalar" className="flex items-center justify-between gap-4 pt-2"><button type="button" disabled={!query.data.previous} onClick={() => setPage(value => Math.max(1, value - 1))} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40">Oldingi</button><span className="text-sm">{page}-sahifa</span><button type="button" disabled={!query.data.next} onClick={() => setPage(value => value + 1)} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40">Keyingi</button></nav>}
    </>}
    {preview && <MaterialPreview resource={preview} onClose={() => setPreview(null)} />}
  </section>;
}
