import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { AttemptStatusBadge, EmptyState } from "../ResultsHistory/resultsHistoryShared.jsx";
import {
  buildTeacherNames,
  formatDateTime,
  formatNumber,
  formatPercent,
  safeArray,
  toNumber,
} from "../ResultsHistory/resultsHistoryUtils.js";
export const StudentResultRow = ({ studentEntry, onOpenDetail }) => {
  const progressWidth = Math.max(8, Math.min(100, toNumber(studentEntry.bestPercent)));

  return (
    <div className="rounded-[1.5rem] border border-slate-200/80 bg-white/85 p-4 shadow-[0_16px_50px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-950/70">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,0.7fr)_minmax(0,0.55fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_auto] xl:items-center">
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold text-slate-950 dark:text-white">
            {studentEntry.student.fullName}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <AttemptStatusBadge tone="slate">{studentEntry.student.hemisId || "HEMIS yo'q"}</AttemptStatusBadge>
            <AttemptStatusBadge tone="blue">
              {studentEntry.student.group.name || "Guruh biriktirilmagan"}
            </AttemptStatusBadge>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
            Guruh
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {studentEntry.student.group.name || "-"}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
            Urinishlar
          </p>
          <p className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
            {formatNumber(studentEntry.attemptsCount)}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
            Eng yaxshi foiz
          </p>
          <div className="mt-2 flex items-center gap-3">
            <p className="text-sm font-extrabold text-slate-950 dark:text-white">
              {formatPercent(studentEntry.bestPercent)}
            </p>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500"
                style={{ width: `${progressWidth}%` }}
              />
            </div>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
            So'nggi urinish
          </p>
          <p className="mt-2 text-sm font-medium leading-6 text-slate-700 dark:text-slate-300">
            {formatDateTime(studentEntry.latestAttemptAt)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(studentEntry)}
          className="inline-flex h-11 items-center justify-center rounded-2xl bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
        >
          Batafsil
        </button>
      </div>
    </div>
  );
};

export const SectionResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Kurs test natijalari topilmadi"
        description="Tanlangan filtrlar bilan o'qituvchiga tegishli kurs testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="space-y-5">
      {groups.map((courseGroup, groupIndex) => (
        <details
          key={`${courseGroup.course.id || courseGroup.course.title}-${courseGroup.category.id || courseGroup.category.title}`}
          open={groupIndex < 2}
          className="group rounded-[2rem] border border-slate-200/80 bg-white/90 shadow-[0_20px_70px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950/76"
        >
          <summary className="list-none cursor-pointer p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <AttemptStatusBadge tone="blue">Bo'lim kursi</AttemptStatusBadge>
                  <AttemptStatusBadge tone="slate">{courseGroup.category.title}</AttemptStatusBadge>
                </div>
                <h3 className="mt-4 text-2xl font-extrabold text-slate-950 dark:text-white">
                  {courseGroup.course.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
                  {buildTeacherNames(courseGroup.course.teachers)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                    Talabalar
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
                    {formatNumber(courseGroup.studentsCount)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                    Urinishlar
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
                    {formatNumber(courseGroup.attemptsCount)}
                  </p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition group-open:rotate-180 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <ChevronDownIcon className="h-5 w-5" />
                </div>
              </div>
            </div>
          </summary>

          <div className="border-t border-slate-200/70 px-5 pb-5 pt-5 dark:border-slate-800 sm:px-6 sm:pb-6">
            <div className="space-y-4">
              {safeArray(courseGroup.sections).map((sectionGroup, sectionIndex) => (
                <details
                  key={`${sectionGroup.section.id || sectionGroup.section.title}-${sectionIndex}`}
                  open={sectionIndex === 0}
                  className="group/section rounded-[1.75rem] border border-slate-200/80 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <summary className="list-none cursor-pointer p-5 [&::-webkit-details-marker]:hidden">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-2">
                          <AttemptStatusBadge tone="blue">
                            {sectionGroup.section.order !== null ? `Bo'lim ${sectionGroup.section.order}` : "Bo'lim"}
                          </AttemptStatusBadge>
                          <AttemptStatusBadge tone="green">
                            O'tish {formatPercent(sectionGroup.quiz.passPercent)}
                          </AttemptStatusBadge>
                          <AttemptStatusBadge tone="slate">
                            {formatNumber(sectionGroup.quiz.questionsCount)} savol
                          </AttemptStatusBadge>
                          <AttemptStatusBadge tone="amber">
                            {formatNumber(sectionGroup.quiz.timeLimitMinutes)} min
                          </AttemptStatusBadge>
                        </div>
                        <h4 className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">
                          {sectionGroup.section.title}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                        <div className="rounded-2xl bg-white px-4 py-3 dark:bg-slate-950">
                          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                            Talabalar
                          </p>
                          <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                            {formatNumber(sectionGroup.studentsCount)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white px-4 py-3 dark:bg-slate-950">
                          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                            Urinishlar
                          </p>
                          <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                            {formatNumber(sectionGroup.attemptsCount)}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition group-open/section:rotate-180 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                          <ChevronDownIcon className="h-5 w-5" />
                        </div>
                      </div>
                    </div>
                  </summary>

                  <div className="border-t border-slate-200/70 px-4 pb-4 pt-4 dark:border-slate-800 sm:px-5 sm:pb-5">
                    <div className="space-y-3">
                      {safeArray(sectionGroup.students).map((studentEntry) => (
                        <StudentResultRow
                          key={`${studentEntry.student.id || studentEntry.student.hemisId}-${studentEntry.latestAttemptAt}`}
                          studentEntry={studentEntry}
                          onOpenDetail={(entry) =>
                            onOpenDetail({
                              ...entry,
                              contextLabel: `${courseGroup.course.title} -> ${sectionGroup.section.title}`,
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </details>
      ))}
    </div>
  );
};
export const CategoryResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Kategoriya natijalari topilmadi"
        description="Tanlangan filtrlar bilan o'qituvchiga tegishli kategoriya testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="space-y-5">
      {groups.map((categoryGroup, groupIndex) => (
        <details
          key={`${categoryGroup.category.id || categoryGroup.category.title}-${groupIndex}`}
          open={groupIndex < 2}
          className="group rounded-[2rem] border border-slate-200/80 bg-white/90 shadow-[0_20px_70px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950/76"
        >
          <summary className="list-none cursor-pointer p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <AttemptStatusBadge tone="green">Kategoriya natijasi</AttemptStatusBadge>
                  <AttemptStatusBadge tone="slate">
                    {formatNumber(categoryGroup.quizzes.length)} test ko'rinadi
                  </AttemptStatusBadge>
                </div>
                <h3 className="mt-4 text-2xl font-extrabold text-slate-950 dark:text-white">
                  {categoryGroup.category.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                    Talabalar
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
                    {formatNumber(categoryGroup.studentsCount)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                    Urinishlar
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white">
                    {formatNumber(categoryGroup.attemptsCount)}
                  </p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition group-open:rotate-180 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <ChevronDownIcon className="h-5 w-5" />
                </div>
              </div>
            </div>
          </summary>

          <div className="border-t border-slate-200/70 px-5 pb-5 pt-5 dark:border-slate-800 sm:px-6 sm:pb-6">
            <div className="space-y-4">
              {safeArray(categoryGroup.quizzes).map((quizGroup, quizIndex) => (
                <details
                  key={`${quizGroup.quiz.id || quizGroup.quiz.title}-${quizIndex}`}
                  open={quizIndex === 0}
                  className="group/quiz rounded-[1.75rem] border border-slate-200/80 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <summary className="list-none cursor-pointer p-5 [&::-webkit-details-marker]:hidden">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-2">
                          <AttemptStatusBadge tone="green">
                            O'tish {formatPercent(quizGroup.quiz.passPercent)}
                          </AttemptStatusBadge>
                          <AttemptStatusBadge tone="slate">
                            {formatNumber(quizGroup.quiz.questionsCount)} savol
                          </AttemptStatusBadge>
                          <AttemptStatusBadge tone="amber">
                            {formatNumber(quizGroup.quiz.timeLimitMinutes)} min
                          </AttemptStatusBadge>
                        </div>
                        <h4 className="mt-4 text-xl font-extrabold text-slate-950 dark:text-white">
                          {quizGroup.quiz.title}
                        </h4>
                        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                          {quizGroup.quiz.teacher.fullName || "O'qituvchi ko'rsatilmagan"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                        <div className="rounded-2xl bg-white px-4 py-3 dark:bg-slate-950">
                          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                            Talabalar
                          </p>
                          <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                            {formatNumber(quizGroup.studentsCount)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white px-4 py-3 dark:bg-slate-950">
                          <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                            Urinishlar
                          </p>
                          <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
                            {formatNumber(quizGroup.attemptsCount)}
                          </p>
                        </div>
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition group-open/quiz:rotate-180 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                          <ChevronDownIcon className="h-5 w-5" />
                        </div>
                      </div>
                    </div>
                  </summary>

                  <div className="border-t border-slate-200/70 px-4 pb-4 pt-4 dark:border-slate-800 sm:px-5 sm:pb-5">
                    <div className="space-y-3">
                      {safeArray(quizGroup.students).map((studentEntry) => (
                        <StudentResultRow
                          key={`${studentEntry.student.id || studentEntry.student.hemisId}-${studentEntry.latestAttemptAt}`}
                          studentEntry={studentEntry}
                          onOpenDetail={(entry) =>
                            onOpenDetail({
                              ...entry,
                              contextLabel: `${categoryGroup.category.title} -> ${quizGroup.quiz.title}`,
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </details>
      ))}
    </div>
  );
};

