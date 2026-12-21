import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { intellect, errorText } from "./api.js";

export default function LocalLibrary() {
  const [course, setCourse] = useState("");
  const [search, setSearch] = useState("");
  const query = useQuery({ queryKey: ["intellect", "local-library"], queryFn: () => intellect("local-library/") });
  if (query.isPending) return <p role="status" className="p-6 text-slate-500">Lokal video va testlar yuklanmoqda…</p>;
  if (query.isError) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{errorText(query.error)} <button className="underline" onClick={() => query.refetch()}>Qayta urinish</button></div>;
  const { videos, tests, summary, detail } = query.data;
  const courses = [...new Map([...videos, ...tests].filter(item => item.course).map(item => [item.course, item.course_title])).entries()];
  const matches = item => (!course || String(item.course) === course) && `${item.title} ${item.course_title}`.toLocaleLowerCase().includes(search.toLocaleLowerCase());
  const shownVideos = videos.filter(matches);
  const shownTests = tests.filter(matches);
  return <div className="space-y-7">
    <div className="grid gap-3 sm:grid-cols-3">{[["Video darslar", summary.video_lessons], ["Savolli testlar", summary.tests], ["Test savollari", summary.questions]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</div>
    <p className="text-sm text-slate-500">{detail}</p>
    <div className="grid gap-3 sm:grid-cols-2"><input aria-label="Video yoki testni qidirish" placeholder="Video, mavzu yoki kurs nomi…" value={search} onChange={event => setSearch(event.target.value)} className="rounded-xl border border-slate-300 bg-transparent p-3 dark:border-slate-700" /><select aria-label="Kurs bo‘yicha saralash" value={course} onChange={event => setCourse(event.target.value)} className="rounded-xl border border-slate-300 bg-transparent p-3 dark:border-slate-700"><option value="">Barcha kurslar</option>{courses.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></div>
    <section className="space-y-4"><h2 className="text-xl font-bold">Ko‘rish mumkin bo‘lgan lokal videolar</h2><div className="grid gap-4 md:grid-cols-2">{shownVideos.map(video => <article key={video.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"><div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{video.title}</h3>{video.is_demo && <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-1 text-xs text-indigo-700">Demo video</span>}</div><p className="mt-2 text-sm text-slate-500">{video.course_title} · {video.section_title}</p>{video.is_accessible ? <Link to={video.url} className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Videoni ko‘rish</Link> : <p className="mt-4 text-sm text-amber-700">Avval oldingi dars va testlarni bajaring.</p>}</article>)}</div>{!shownVideos.length && <p className="rounded-xl border p-5 text-sm text-slate-500">Filtrga mos lokal video topilmadi.</p>}</section>
    <section className="space-y-4"><h2 className="text-xl font-bold">Mavjud o‘quv testlari</h2><div className="grid gap-4 md:grid-cols-2">{shownTests.map(test => <article key={`${test.source}-${test.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"><h3 className="font-semibold">{test.title}</h3><p className="mt-2 text-sm text-slate-500">{test.course_title}</p><p className="mt-3 text-xs text-slate-500">Bankda {test.question_count} ta savol · Urinishda {test.selected_count} ta · {test.minutes} daqiqa</p>{test.is_accessible ? <Link to={test.url} className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Testni ochish</Link> : <p className="mt-4 text-sm text-amber-700">{test.reason || "Test hali ochilmagan."}</p>}</article>)}</div>{!shownTests.length && <p className="rounded-xl border p-5 text-sm text-slate-500">Filtrga mos savolli test yo‘q.</p>}</section>
    {summary.missing_video_files > 0 && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Bazadagi {summary.missing_video_files} ta eski darsning asl video fayli lokal omborda yo‘q. Ular bu ro‘yxatga kiritilmadi; asl fayl yuklangach ko‘rish mumkin bo‘ladi.</p>}
  </div>;
}
