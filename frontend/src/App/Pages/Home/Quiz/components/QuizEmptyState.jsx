import { DocumentTextIcon } from "@heroicons/react/24/outline";

export default function QuizEmptyState() {
  return (
    <div className="rounded-[2rem] border border-dashed border-slate-300 bg-white/90 p-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900/85">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <DocumentTextIcon className="h-8 w-8" />
      </div>
      <h2 className="mt-5 text-2xl font-extrabold text-slate-950 dark:text-white">
        Hozircha test topilmadi
      </h2>
      <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
        Yangi testlar ochilganda shu sahifada ko'rinadi. Faol sessiya tark etilsa
        jarayon saqlanmaydi va keyingi kirishda test boshidan boshlanadi.
      </p>
    </div>
  );
}
