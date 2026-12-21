export default function ProfileInfoCard({ actions = null, icon: IconComponent, label, value }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5 transition-colors dark:border-slate-700/40 dark:bg-slate-800/70">
      <div className="mb-3 flex items-center gap-2">
        {IconComponent ? (
          <IconComponent className="h-5 w-5 text-indigo-600 dark:text-indigo-300" />
        ) : null}
        <p className="text-[11px] font-semibold text-gray-500 dark:text-slate-400">
          {label}
        </p>
      </div>

      <p className="break-words text-xl font-bold text-gray-900 dark:text-white">{value}</p>
      {actions ? <div className="mt-4 flex flex-col gap-2 sm:flex-row">{actions}</div> : null}
    </div>
  );
}
