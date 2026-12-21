import {
  BookOpenIcon,
  BuildingOffice2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpDownIcon,
  MagnifyingGlassIcon,
  RectangleStackIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export default function CertificateTypePicker({
  categoryOptions,
  courseOptions,
  filteredTypeOptions,
  isCategoryError,
  isCategoryLoading,
  isCourseError,
  isCourseLoading,
  isElearnExpanded,
  isError,
  isLoading,
  isOpen,
  onSelect,
  onSelectAll,
  onSelectCategory,
  onSelectCourse,
  onSelectElearn,
  onToggle,
  selectedCategoryId,
  selectedCourseId,
  selectedFilterLabel,
  selectedFilterMode,
  selectedTypeId,
  setTypeSearch,
  typeOptions,
  typePickerRef,
  typeSearch,
  typeSearchInputRef,
}) {
  const isAllSelected = selectedFilterMode === "all";
  const isElearnRootSelected =
    selectedFilterMode === "elearn" &&
    selectedCategoryId === "all" &&
    selectedCourseId === "all";

  return (
    <div
      ref={typePickerRef}
      className="relative min-w-[280px] max-w-[420px] flex-1 sm:flex-none"
    >
      <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Sertifikat turi
      </span>

      <button
        type="button"
        onClick={onToggle}
        title={isLoading ? "Sertifikat turlari yuklanmoqda" : selectedFilterLabel}
        className={`flex h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 text-left shadow-sm transition-all ${
          isOpen
            ? "border-sky-500 bg-white ring-4 ring-sky-100 dark:border-sky-400 dark:bg-slate-950/80 dark:ring-sky-500/10"
            : "border-[#e5e7eb] bg-white hover:border-slate-300 hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-slate-700 dark:hover:bg-slate-900"
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {selectedFilterLabel}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isAllSelected ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              {typeOptions.length}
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
                ref={typeSearchInputRef}
                type="text"
                value={typeSearch}
                onChange={(event) => setTypeSearch(event.target.value)}
                placeholder="Tur nomi bo'yicha qidiring"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-11 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-white dark:focus:bg-slate-900"
              />
              {typeSearch ? (
                <button
                  type="button"
                  onClick={() => setTypeSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              ) : null}
            </label>
          </div>

          <div className="certificate-scrollbar max-h-96 space-y-2 overflow-y-auto p-2">
            <button
              type="button"
              onClick={onSelectAll}
              className={`flex w-full items-start justify-between gap-3 rounded-[1.4rem] border px-3.5 py-3 text-left transition-all ${
                isAllSelected
                  ? "border-indigo-500 bg-indigo-50 shadow-sm dark:border-indigo-400/40 dark:bg-indigo-500/10"
                  : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Barcha turlar
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {typeOptions.length} ta tur ichidan ko'rsatish
                </p>
              </div>

              {isAllSelected ? (
                <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
              ) : null}
            </button>

            <div className="rounded-[1.4rem] border border-slate-200 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={onSelectElearn}
                className={`flex w-full items-start justify-between gap-3 rounded-[1.1rem] border px-3.5 py-3 text-left transition-all ${
                  selectedFilterMode === "elearn"
                    ? "border-sky-500 bg-sky-50 shadow-sm dark:border-sky-400/40 dark:bg-sky-500/10"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-300">
                    <RectangleStackIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">eLearn</p>
                    <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Faqat ichki sertifikatlarni ko'rsatish
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isElearnRootSelected ? (
                    <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
                  ) : null}
                  <ChevronDownIcon
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform dark:text-slate-500 ${
                      isElearnExpanded ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              {isElearnExpanded ? (
                <div className="mt-2 space-y-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                  {isCategoryLoading ? (
                    <div className="rounded-[1.1rem] border border-dashed border-slate-300 bg-white px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Kafedralar yuklanmoqda
                      </p>
                    </div>
                  ) : isCategoryError ? (
                    <div className="rounded-[1.1rem] border border-dashed border-rose-300 bg-rose-50 px-4 py-6 text-center dark:border-rose-900 dark:bg-rose-950/30">
                      <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                        Kafedralarni yuklab bo'lmadi
                      </p>
                    </div>
                  ) : categoryOptions.length > 0 ? (
                    categoryOptions.map((category) => {
                      const isCategorySelected =
                        selectedFilterMode === "elearn" &&
                        selectedCategoryId === category.value &&
                        selectedCourseId === "all";
                      const isCategoryExpanded = selectedCategoryId === category.value;

                      return (
                        <div
                          key={category.value}
                          className="overflow-hidden rounded-[1.1rem] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectCategory(category.value)}
                            className={`flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left transition-all ${
                              isCategorySelected
                                ? "bg-sky-50 dark:bg-sky-500/10"
                                : "hover:bg-slate-50 dark:hover:bg-slate-900"
                            }`}
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                                <BuildingOffice2Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                  {category.label}
                                </p>
                                <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  To'liq kafedra bo'yicha ko'rsatish
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {isCategorySelected ? (
                                <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
                              ) : null}
                              {isCategoryExpanded ? (
                                <ChevronDownIcon className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                              ) : (
                                <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                              )}
                            </div>
                          </button>

                          {isCategoryExpanded ? (
                            <div className="space-y-2 border-t border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/50">
                              <button
                                type="button"
                                onClick={() => onSelectCategory(category.value)}
                                className={`flex w-full items-start justify-between gap-3 rounded-[1rem] border px-3 py-2.5 text-left transition-all ${
                                  isCategorySelected
                                    ? "border-sky-500 bg-sky-50 dark:border-sky-400/40 dark:bg-sky-500/10"
                                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    Barcha kurslar
                                  </p>
                                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {category.label} ichidagi hamma kurslar
                                  </p>
                                </div>

                                {isCategorySelected ? (
                                  <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
                                ) : null}
                              </button>

                              {isCourseLoading ? (
                                <div className="rounded-[1rem] border border-dashed border-slate-300 bg-white px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
                                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    Kurslar yuklanmoqda
                                  </p>
                                </div>
                              ) : isCourseError ? (
                                <div className="rounded-[1rem] border border-dashed border-rose-300 bg-rose-50 px-4 py-6 text-center dark:border-rose-900 dark:bg-rose-950/30">
                                  <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                                    Kurslarni yuklab bo'lmadi
                                  </p>
                                </div>
                              ) : courseOptions.length > 0 ? (
                                courseOptions.map((course) => {
                                  const isCourseSelected =
                                    selectedFilterMode === "elearn" &&
                                    selectedCategoryId === category.value &&
                                    selectedCourseId === course.value;

                                  return (
                                    <button
                                      key={course.value}
                                      type="button"
                                      onClick={() => onSelectCourse(category.value, course.value)}
                                      className={`flex w-full items-start justify-between gap-3 rounded-[1rem] border px-3 py-2.5 text-left transition-all ${
                                        isCourseSelected
                                          ? "border-sky-500 bg-sky-50 dark:border-sky-400/40 dark:bg-sky-500/10"
                                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                                      }`}
                                    >
                                      <div className="flex min-w-0 items-start gap-3">
                                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                                          <BookOpenIcon className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0">
                                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                            {course.label}
                                          </p>
                                          <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                            Kurs bo'yicha filtrlash
                                          </p>
                                        </div>
                                      </div>

                                      {isCourseSelected ? (
                                        <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
                                      ) : null}
                                    </button>
                                  );
                                })
                              ) : (
                                <div className="rounded-[1rem] border border-dashed border-slate-300 bg-white px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
                                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    Kurs topilmadi
                                  </p>
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-[1.1rem] border border-dashed border-slate-300 bg-white px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Kafedralar topilmadi
                      </p>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {isLoading ? (
              <div className="rounded-[1.4rem] border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-950/60">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Turlar yuklanmoqda
                </p>
              </div>
            ) : isError ? (
              <div className="rounded-[1.4rem] border border-dashed border-rose-300 bg-rose-50 px-4 py-10 text-center dark:border-rose-900 dark:bg-rose-950/30">
                <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                  Turlarni yuklab bo'lmadi
                </p>
              </div>
            ) : filteredTypeOptions.length > 0 ? (
              filteredTypeOptions.map((option) => {
                const isActive =
                  selectedFilterMode === "type" && option.value === selectedTypeId;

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
                  Hech qanday tur topilmadi
                </p>
                <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Qidiruv matnini o'zgartirib ko'ring.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
