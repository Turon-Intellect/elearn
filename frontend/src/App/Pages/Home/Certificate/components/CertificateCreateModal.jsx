import { certificateFormInputClassName } from "../certificateAppUtils.js";

const normalizeDayMonthYearInput = (value) => {
  const text = String(value ?? "").trim();
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return [day.padStart(2, "0"), month.padStart(2, "0"), year].join("-");
  }

  const digits = text.replace(/\D/g, "").slice(0, 8);
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);

  return [day, month, year].filter(Boolean).join("-");
};

export default function CertificateCreateModal({
  certificateTypeOptions,
  certificateTypesError,
  certificateTypesLoading,
  createPending,
  existingFileLabel = "Joriy PDF",
  existingFileUrl = "",
  fileInputRef,
  formValues,
  isFileRequired = true,
  isOpen,
  mode = "create",
  onClose,
  onFieldChange,
  onFileChange,
  onSubmit,
  selectedFile,
  selectedFilePreviewUrl,
  submitLabel,
  submittingLabel,
}) {
  if (!isOpen) return null;

  const isEditMode = mode === "edit";
  const modalTitle = isEditMode ? "Sertifikatni tahrirlash" : "Sertifikat qo'shish";
  const modalDescription = isEditMode
    ? "Ma'lumotlarni yangilang. PDF tanlanmasa, joriy fayl saqlanib qoladi."
    : "Soha, manba, olingan sana, sabab va sertifikat PDF faylini kiriting.";
  const resolvedSubmitLabel = submitLabel || (isEditMode ? "Saqlash" : "Yuborish");
  const resolvedSubmittingLabel =
    submittingLabel || (isEditMode ? "Saqlanmoqda..." : "Yuborilmoqda...");
  const handleDateFieldChange = (event) => {
    onFieldChange({
      target: {
        name: event.target.name,
        value: normalizeDayMonthYearInput(event.target.value),
      },
    });
  };

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Formani yopish"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-6 border-b border-slate-200 px-6 py-5 dark:border-slate-800 md:px-8">
          <div>
            <p
              className={`text-[11px] font-semibold ${
                isEditMode
                  ? "text-amber-600 dark:text-amber-300"
                  : "text-blue-600 dark:text-blue-400"
              }`}
            >
              Tashqi sertifikat
            </p>
            <h3 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white md:text-3xl">
              {modalTitle}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {modalDescription}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={createPending}
            className="rounded-2xl border border-slate-200 bg-white p-3 text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={onSubmit} className="px-6 py-6 md:px-8">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                {isEditMode ? "Sertifikat turi (ixtiyoriy)" : "Sertifikat turi"}
              </span>
              <select
                name="certificate_type_id"
                value={formValues.certificate_type_id}
                onChange={onFieldChange}
                disabled={certificateTypesLoading || createPending}
                className={certificateFormInputClassName}
              >
                <option value="">
                  {certificateTypesLoading
                    ? "Turlar yuklanmoqda..."
                    : isEditMode
                      ? "Sertifikat turi tanlanmasa ham bo'ladi"
                      : "Sertifikat turini tanlang"}
                </option>
                {certificateTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                {isEditMode
                  ? "Tanlansa backendga `certificate_type` sifatida ID yuboriladi. Bo'sh qolsa, tur o'zgarmaydi."
                  : "Tanlangan tur IDsi backendga `certificate_type` sifatida yuboriladi."}
              </p>
              {certificateTypesError ? (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                  Sertifikat turlari yuklanmadi. Qayta urinib ko'ring.
                </p>
              ) : null}
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Soha
              </span>
              <input
                type="text"
                name="soha"
                value={formValues.soha}
                onChange={onFieldChange}
                placeholder="Masalan, IT"
                className={certificateFormInputClassName}
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Qayerdan oldi
              </span>
              <input
                type="text"
                name="qayerdan_oldi"
                value={formValues.qayerdan_oldi}
                onChange={onFieldChange}
                placeholder="Masalan, Coursera"
                className={certificateFormInputClassName}
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Qachon oldi
              </span>
              <input
                type="text"
                name="qachon_oldi"
                value={formValues.qachon_oldi}
                onChange={handleDateFieldChange}
                inputMode="numeric"
                maxLength={10}
                placeholder="kun-oy-yil, masalan: 25-04-2026"
                className={certificateFormInputClassName}
              />
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                Sana har doim kun-oy-yil tartibida kiritiladi: `25-04-2026`.
              </p>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nima uchun oldi
              </span>
              <input
                type="text"
                name="nima_uchun_oldi"
                value={formValues.nima_uchun_oldi}
                onChange={onFieldChange}
                placeholder="Masalan, Savodini oshirish"
                className={certificateFormInputClassName}
              />
            </label>
          </div>

          <div className="mt-4 rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Sertifikat PDF
              </span>
              <input
                ref={fileInputRef}
                type="file"
                name="pdf"
                accept="application/pdf,.pdf"
                onChange={onFileChange}
                disabled={createPending}
                className={`block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:px-4 file:py-2 file:font-semibold file:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${
                  isEditMode
                    ? "file:bg-amber-500 hover:file:bg-amber-400 dark:file:bg-amber-500"
                    : "file:bg-blue-600 hover:file:bg-blue-500 dark:file:bg-blue-500"
                }`}
              />
            </label>

            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              {isFileRequired
                ? "Backend maydoni `pdf`, bu yerda PDF fayl majburiy va preview ham shu fayldan olinadi."
                : "Yangi PDF tanlasangiz joriy fayl almashtiriladi. Tanlamasangiz mavjud PDF saqlanadi."}
            </p>

            {selectedFile ? (
              <div className="mt-4 grid gap-4 md:grid-cols-[1fr_220px]">
                <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedFile.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  {selectedFilePreviewUrl ? (
                    <iframe
                      src={selectedFilePreviewUrl}
                      title="Tanlangan PDF preview"
                      className="h-40 w-full bg-white"
                    />
                  ) : (
                    <div className="flex h-40 items-center justify-center">
                      <div className="text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400">
                          <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.8">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19.5 14.25v-8.25a2.25 2.25 0 00-2.25-2.25h-8.25m10.5 10.5L16.5 21m3-6.75h-3a3 3 0 01-3-3v-3m0 0L9 3.75M13.5 8.25H7.5A2.25 2.25 0 005.25 10.5v8.25A2.25 2.25 0 007.5 21h9"
                            />
                          </svg>
                        </div>
                        <p className="mt-3 text-sm font-extrabold text-slate-800 dark:text-slate-100">
                          PDF
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : existingFileUrl ? (
              <div className="mt-4 grid gap-4 md:grid-cols-[1fr_220px]">
                <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {existingFileLabel}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Mavjud fayl. Yangi PDF tanlanmasa, shu fayl saqlanadi.
                  </p>
                  <a
                    href={existingFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/15"
                  >
                    PDFni ochish
                  </a>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  <iframe
                    src={existingFileUrl}
                    title="Joriy PDF preview"
                    className="h-40 w-full bg-white"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={createPending}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Bekor qilish
            </button>

            <button
              type="submit"
              disabled={createPending}
              className={`inline-flex items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                isEditMode
                  ? "bg-amber-500 hover:bg-amber-400"
                  : "bg-blue-600 hover:bg-blue-500"
              }`}
            >
              {createPending ? resolvedSubmittingLabel : resolvedSubmitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
