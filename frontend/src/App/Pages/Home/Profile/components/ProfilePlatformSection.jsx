import {
  EyeIcon,
  EyeSlashIcon,
  GlobeAltIcon,
  KeyIcon,
  PlusIcon,
  TrashIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";

export default function ProfilePlatformSection({
  hasPlatformChanges,
  onAddPlatform,
  onFieldChange,
  onRemovePlatform,
  onSave,
  platformCredentials,
  savePending,
  togglePasswordVisibility,
  visiblePasswords,
}) {
  return (
    <div className="mt-8 rounded-4xl border border-slate-200 bg-slate-50/70 p-5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900/60 md:p-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold text-slate-500">
            Boshqa platformalaringizni login parolini unitmaslik uchun shu yerda
            saqlashingiz mumkin
          </p>
          <p className="text-[11px] font-semibold text-slate-500">
            Malumotlaringiz shifrlangan va xavfsiz
          </p>
        </div>

        <button
          type="button"
          onClick={onAddPlatform}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <PlusIcon className="h-5 w-5" />
          Platform qo'shish
        </button>
      </div>

      <div className="mt-5 flex flex-col gap-4">
        {platformCredentials.length > 0 ? (
          platformCredentials.map((item, index) => (
            <div
              key={item.id || `platform-${index}`}
              className="rounded-[1.6rem] border border-slate-200 bg-white p-4 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-950/70"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-500">Platforma #{index + 1}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Login va parol ma'lumotlari
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemovePlatform(index)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600 transition-all hover:bg-rose-100 active:scale-[0.98] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  <TrashIcon className="h-4 w-4" />
                  O'chirish
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <GlobeAltIcon className="h-4 w-4" />
                    Platforma nomi
                  </span>
                  <input
                    type="text"
                    value={item.platform_name}
                    onChange={(event) =>
                      onFieldChange(index, "platform_name", event.target.value)
                    }
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    placeholder="Instagram"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <GlobeAltIcon className="h-4 w-4" />
                    Platforma havolasi
                  </span>
                  <input
                    type="url"
                    value={item.platform_link}
                    onChange={(event) =>
                      onFieldChange(index, "platform_link", event.target.value)
                    }
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    placeholder="https://instagram.com/username"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <UserCircleIcon className="h-4 w-4" />
                    Foydalanuvchi nomi
                  </span>
                  <input
                    type="text"
                    value={item.username}
                    onChange={(event) => onFieldChange(index, "username", event.target.value)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    placeholder="ali_insta"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <KeyIcon className="h-4 w-4" />
                    Parol
                  </span>
                  <div className="relative">
                    <input
                      type={visiblePasswords[index] ? "text" : "password"}
                      value={item.password}
                      onChange={(event) => onFieldChange(index, "password", event.target.value)}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 pr-12 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      placeholder="Parol"
                    />
                    <button
                      type="button"
                      onClick={() => togglePasswordVisibility(index)}
                      className="absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center justify-center rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      aria-label={
                        visiblePasswords[index]
                          ? "Parolni yashirish"
                          : "Parolni ko'rsatish"
                      }
                    >
                      {visiblePasswords[index] ? (
                        <EyeSlashIcon className="h-5 w-5" />
                      ) : (
                        <EyeIcon className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </label>
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-[1.6rem] border border-dashed border-slate-300 bg-white/70 px-5 py-8 text-center dark:border-slate-700 dark:bg-slate-950/40">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
              Hozircha platforma ma'lumotlari yo'q.
            </p>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {hasPlatformChanges
            ? "O'zgarishlar bor, saqlash uchun to'liq list yuboriladi."
            : "Saqlangan holat bilan bir xil."}
        </p>

        <button
          type="button"
          onClick={onSave}
          disabled={savePending || !hasPlatformChanges}
          className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
        >
          {savePending ? "Saqlanmoqda..." : "Saqlash"}
        </button>
      </div>
    </div>
  );
}
