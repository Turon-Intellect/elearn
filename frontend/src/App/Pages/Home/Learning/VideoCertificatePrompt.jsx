export default function VideoCertificatePrompt({
  isCertificateProcessing,
  onClose,
  onConfirm,
}) {
  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Sertifikat modalini yopish"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <p className="text-[11px] font-extrabold text-amber-500">Certificate Ready</p>
          <h3 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            Sertifikatni olish mumkin
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
            Kurs muvaffaqiyatli yakunlangan. Sertifikat fayli hali tayyorlanmagan,
            xohlasangiz hozir frontend uni chizib, backendga yuklaydi.
          </p>
        </div>

        <div className="px-6 py-5">
          <div className="rounded-[1.5rem] bg-slate-50 p-4 dark:bg-slate-800/70">
            <p className="text-[10px] font-extrabold text-slate-500">Keyingi qadam</p>
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Sertifikatni olish bosilganda PDF yaratiladi va tayyor link ochiladi.
            </p>
          </div>

          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isCertificateProcessing}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Keyinroq
            </button>

            <button
              type="button"
              onClick={onConfirm}
              disabled={isCertificateProcessing}
              className="inline-flex items-center justify-center rounded-2xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCertificateProcessing ? "Tayyorlanmoqda..." : "Sertifikatni olish"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
