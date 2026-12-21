import {
  AcademicCapIcon,
  ClipboardDocumentIcon,
  IdentificationIcon,
  LockClosedIcon,
  UserGroupIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import {
  formatAvgMark,
  getGroupLabel,
  getStudentFullName,
  getStudentInitials,
  resolveImageUrl,
} from "./studentShared";

const DetailItem = ({ icon, label, value }) => {
  const IconComponent = icon;

  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-900">
    <div className="flex items-center gap-2">
      <IconComponent className="h-4 w-4 text-slate-500 dark:text-slate-400" />
      <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-500">
        {label}
      </p>
    </div>
    <p className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">{value}</p>
  </div>
  );
};

export default function StudentCard({
  student,
  hasImageError = false,
  onImageError,
  hemisId = "",
  onVerify,
  onCopy,
  canCopy = false,
}) {
  const studentImage = resolveImageUrl(student?.image);
  const displayName = getStudentFullName(student);
  const initials = getStudentInitials(student);

  return (
    <article className="rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_18px_45px_-30px_rgba(15,23,42,0.55)] transition-all hover:-translate-y-0.5 hover:shadow-[0_20px_60px_-30px_rgba(15,23,42,0.65)] dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="mx-auto h-28 w-24 shrink-0 overflow-hidden rounded-[1.4rem] border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 sm:mx-0">
          {studentImage && !hasImageError ? (
            <img
              src={studentImage}
              alt={displayName}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={onImageError}
              draggable={false}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-amber-100 to-orange-50 dark:from-slate-800 dark:to-slate-900">
              <span className="text-3xl font-extrabold text-amber-600 dark:text-amber-300">
                {initials}
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="break-words text-lg font-extrabold text-slate-900 dark:text-white">
                {displayName}
              </h3>
              <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-500">
                {student?.third_name || "Sharif kiritilmagan"}
              </p>
            </div>

            <div className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-extrabold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              {student?.kurs || "Kurs yo'q"}
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <DetailItem
              icon={UserGroupIcon}
              label="Group"
              value={getGroupLabel(student?.group)}
            />
            <DetailItem
              icon={AcademicCapIcon}
              label="Avg Mark"
              value={formatAvgMark(student?.avg_mark)}
            />
            <DetailItem
              icon={UserIcon}
              label="Ism"
              value={student?.first_name || "Talaba"}
            />
            <DetailItem
              icon={IdentificationIcon}
              label="Hemis id"
              value={hemisId || "Tasdiqlash orqali olish"}
            />
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onVerify}
              className="flex-1 cursor-pointer rounded-2xl bg-slate-900 px-4 py-3 text-sm font-extrabold text-white transition-all hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <span className="inline-flex items-center justify-center gap-2">
                <LockClosedIcon className="h-5 w-5" />
                <span>{hemisId ? "Qayta tasdiqlash / parol" : "Hemis id ni olish"}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onCopy}
              disabled={!canCopy}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 transition-all hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ClipboardDocumentIcon className="h-5 w-5" />
              Nusxalash
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

