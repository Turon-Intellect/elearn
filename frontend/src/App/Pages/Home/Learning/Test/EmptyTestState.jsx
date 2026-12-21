import { ArrowLeftIcon, DocumentTextIcon } from "@heroicons/react/24/solid";

export default function EmptyTestState({ onReturn, buttonLabel }) {
  return (
    <div className="min-h-screen bg-transparent px-4 py-6 text-slate-900 dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-xl items-center justify-center">
        <div className="w-full rounded-[2rem] border border-slate-200 bg-white p-8 text-center shadow-[0_24px_60px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <DocumentTextIcon className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold">Test ma'lumotlari topilmadi</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
            Test sahifasi to'g'ridan-to'g'ri ochilgan bo'lishi mumkin. Testni qayta
            boshlash uchun oldingi sahifaga qayting.
          </p>
          <button
            type="button"
            onClick={onReturn}
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-[1.2rem] bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <ArrowLeftIcon className="h-5 w-5" />
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
