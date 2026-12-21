import {
  CheckIcon,
  ChevronUpDownIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export default function CertificateOwnerPicker({
  filteredOwnerOptions,
  isOpen,
  onSelect,
  onToggle,
  ownerOptions,
  ownerPickerRef,
  ownerSearch,
  ownerSearchInputRef,
  selectedOwnerId,
  selectedOwnerOption,
  setOwnerSearch,
}) {
  return (
    <div
      ref={ownerPickerRef}
      className="relative min-w-[280px] max-w-[420px] flex-1 sm:flex-none"
    >
      <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Sertifikat egasi
      </span>

      <button
        type="button"
        onClick={onToggle}
        title={selectedOwnerOption?.supportText || `${ownerOptions.length} ta egasi mavjud`}
        className={`flex h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 text-left shadow-sm transition-all ${
          isOpen
            ? "border-sky-500 bg-white ring-4 ring-sky-100 dark:border-sky-400 dark:bg-slate-950/80 dark:ring-sky-500/10"
            : "border-[#e5e7eb] bg-white hover:border-slate-300 hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-slate-700 dark:hover:bg-slate-900"
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {selectedOwnerOption?.label || "Barcha foydalanuvchilar"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {selectedOwnerId === "all" ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              {ownerOptions.length}
            </span>
          ) : null}
          <ChevronUpDownIcon className="h-5 w-5 text-slate-400 dark:text-slate-500" />
        </div>
      </button>

      {isOpen ? (
        <div className="absolute right-0 z-30 mt-3 w-full overflow-hidden rounded-[1.4rem] border border-[#e5e7eb] bg-white shadow-[0_24px_70px_rgba(15,23,42,0.16)] dark:border-slate-800 dark:bg-slate-950/95">
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <label className="relative block">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                ref={ownerSearchInputRef}
                type="text"
                value={ownerSearch}
                onChange={(event) => setOwnerSearch(event.target.value)}
                placeholder="Ism yoki nick bo'yicha qidiring"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-11 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-white dark:focus:bg-slate-900"
              />
              {ownerSearch ? (
                <button
                  type="button"
                  onClick={() => setOwnerSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              ) : null}
            </label>
          </div>

          <div className="certificate-scrollbar max-h-84 space-y-2 overflow-y-auto p-2">
            <button
              type="button"
              onClick={() => onSelect("all")}
              className={`flex w-full items-start justify-between gap-3 rounded-[1.4rem] border px-3.5 py-3 text-left transition-all ${
                selectedOwnerId === "all"
                  ? "border-indigo-500 bg-indigo-50 shadow-sm dark:border-indigo-400/40 dark:bg-indigo-500/10"
                  : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Barcha foydalanuvchilar
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {ownerOptions.length} ta user ichidan ko'rsatish
                </p>
              </div>

              {selectedOwnerId === "all" ? (
                <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
              ) : null}
            </button>

            {filteredOwnerOptions.length > 0 ? (
              filteredOwnerOptions.map((option) => {
                const isActive = option.value === selectedOwnerId;

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onSelect(option.value)}
                    className={`flex w-full items-start justify-between gap-3 rounded-[1.4rem] border px-3.5 py-3 text-left transition-all ${
                      isActive
                        ? "border-indigo-500 bg-indigo-50 shadow-sm dark:border-indigo-400/40 dark:bg-indigo-500/10"
                        : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                        {option.label}
                      </p>
                      <p className="mt-1 truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {option.supportText}
                      </p>
                    </div>

                    {isActive ? (
                      <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                    ) : null}
                  </button>
                );
              })
            ) : (
              <div className="rounded-[1.4rem] border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-950/60">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Hech kim topilmadi
                </p>
                <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Nick yoki ismni o'zgartirib qidiring.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
