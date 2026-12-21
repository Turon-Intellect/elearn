import { AcademicCapIcon, BookOpenIcon } from "@heroicons/react/24/outline";

export default function ProfileHero({
  displayName,
  imageError,
  initials,
  onCoursesClick,
  onImageError,
  role,
  userPhotoUrl,
}) {
  return (
    <div className="relative flex h-90 w-full flex-col items-center justify-center overflow-hidden bg-linear-to-br from-blue-50/78 to-indigo-100/66 p-8 backdrop-blur-xl transition-colors duration-500 dark:from-slate-950/78 dark:via-[#0f172a]/74 dark:to-indigo-950/70 md:h-full md:w-5/12">
      <div className="absolute -left-[20%] -top-[20%] h-[50%] w-[50%] rounded-full bg-blue-300/30 blur-[100px] dark:bg-indigo-600/20" />
      <div className="absolute -bottom-[20%] -right-[20%] h-[50%] w-[50%] rounded-full bg-indigo-300/30 blur-[100px] dark:bg-blue-600/20" />

      <div className="relative z-10 w-full max-w-sm">
        <div className="mb-6 w-full overflow-hidden rounded-2xl border-4 border-white bg-white shadow-2xl dark:border-white/10 dark:bg-slate-800">
          <div className="aspect-3/4 w-full">
            {userPhotoUrl && !imageError ? (
              <img
                src={userPhotoUrl}
                alt={displayName}
                className="h-full w-full object-cover object-top"
                onError={onImageError}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-indigo-100 to-blue-50 dark:from-slate-700 dark:to-slate-800">
                <span className="text-6xl font-bold text-indigo-600 dark:text-indigo-300">
                  {initials}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="text-center">
          <h1 className="mb-2 text-3xl font-semibold text-indigo-950 transition-colors dark:text-white md:text-4xl">
            {displayName}
          </h1>

          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-4 py-1.5 shadow-sm backdrop-blur-md transition-colors dark:border-white/10 dark:bg-white/5">
            <AcademicCapIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-300" />
            <span className="text-sm font-semibold text-indigo-800 dark:text-indigo-100">
              {role}
            </span>
          </div>

          <button
            type="button"
            onClick={onCoursesClick}
            className="mx-auto flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <BookOpenIcon className="h-5 w-5" />
            <span>Kurslar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
