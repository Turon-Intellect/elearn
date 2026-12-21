import {
  cleanText,
  formatDateOnly,
  formatDateTime,
  getCertificateSubtitle,
  getCertificateTitle,
  isExternalCertificate,
  resolveAddedAt,
  resolveEarnedAt,
  resolveStudentName,
} from "../certificateShared.jsx";

const gridSurfaceClassName =
  "rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/70";

function EmptyCertificates({ hasActiveTypeFilter, isAdminView, selectedOwnerId }) {
  return (
    <div className="rounded-[1.75rem] border border-dashed border-[#dbe3ee] bg-white px-8 py-14 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_16px_36px_rgba(2,6,23,0.24)]">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
        <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.8">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.5 3.75h9A2.25 2.25 0 0118.75 6v12A2.25 2.25 0 0116.5 20.25h-9A2.25 2.25 0 015.25 18V6A2.25 2.25 0 017.5 3.75z"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 8.25h7.5M8.25 12h7.5M8.25 15.75h4.5" />
        </svg>
      </div>
      <p className="mt-5 text-xl font-semibold text-slate-900 dark:text-white">Sertifikat topilmadi</p>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
        {isAdminView
          ? selectedOwnerId === "all" && !hasActiveTypeFilter
            ? "Hozircha tizimda sertifikatlar mavjud emas."
            : "Tanlangan filter bo'yicha sertifikat topilmadi."
          : "Hozircha sizda sertifikatlar mavjud emas."}
      </p>
    </div>
  );
}

export default function CertificateGrid({
  certificates,
  fallbackStudentName,
  hasActiveTypeFilter,
  isAdminView,
  onOpenCertificate,
  selectedOwnerId,
}) {
  if (certificates.length === 0) {
    return (
      <EmptyCertificates
        hasActiveTypeFilter={hasActiveTypeFilter}
        isAdminView={isAdminView}
        selectedOwnerId={selectedOwnerId}
      />
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {certificates.map((cert) => {
        const external = isExternalCertificate(cert);
        const title = getCertificateTitle(cert);
        const externalSource = cleanText(cert?.qayerdan_oldi, "");
        const externalReason = cleanText(cert?.nima_uchun_oldi, "");
        const subtitle = external
          ? [externalSource, externalReason].filter(Boolean).join(" / ") ||
            getCertificateSubtitle(cert)
          : getCertificateSubtitle(cert);
        const studentName = resolveStudentName(cert, fallbackStudentName);

        return (
          <article
            key={cert.id}
            className={`group flex h-full flex-col rounded-[1.75rem] border p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_44px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_36px_rgba(2,6,23,0.24)] dark:hover:shadow-[0_22px_50px_rgba(2,6,23,0.36)] ${
              external
                ? "border-amber-200/80 bg-white dark:border-amber-500/20 dark:bg-slate-950/80"
                : "border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-950/80"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <span
                    className={`block h-5 w-1 rounded-full ${
                      external ? "bg-amber-400" : "bg-cyan-400"
                    }`}
                  />
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] ${
                      external
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200"
                        : "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-200"
                    }`}
                  >
                    {external ? "Tashqi" : "eLearn"}
                  </span>
                </div>

                <h2 className="mt-4 line-clamp-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {subtitle}
                </p>
              </div>

              <span
                className="shrink-0 rounded-full border border-[#e5e7eb] bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
              >
                #{cert.id}
              </span>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className={gridSurfaceClassName}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Egasi
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {studentName}
                </p>
              </div>

              <div className={gridSurfaceClassName}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Olingan sana
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {formatDateOnly(resolveEarnedAt(cert))}
                </p>
              </div>

              <div className={gridSurfaceClassName}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {external ? "Tizimga qo'shilgan" : "Kategoriya"}
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {external
                    ? formatDateTime(resolveAddedAt(cert))
                    : cleanText(cert?.category_title, "Kategoriya yo'q")}
                </p>
              </div>

              {!external ? (
                <div className={gridSurfaceClassName}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Mentor
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {cleanText(cert?.teacher_names, "Ko'rsatilmagan")}
                  </p>
                </div>
              ) : null}

              {external ? (
                <div className={gridSurfaceClassName}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Sertifikat turi
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {cleanText(cert?.certificate_type_title, "Ko'rsatilmagan")}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-auto pt-5">
              <button
                type="button"
                onClick={() => onOpenCertificate(cert.id)}
                className={`w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition-colors ${
                  external
                    ? "bg-amber-500 hover:bg-amber-400 dark:bg-amber-500 dark:hover:bg-amber-400"
                    : "bg-sky-500 hover:bg-sky-400 dark:bg-sky-500 dark:hover:bg-sky-400"
                }`}
              >
                Sertifikatni ko'rish
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
