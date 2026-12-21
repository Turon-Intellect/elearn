import { AcademicCapIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { AttemptStatusBadge, EmptyState } from "./resultsHistoryShared.jsx";
import {
  buildTeacherNames,
  formatDateTime,
  formatNumber,
  formatPercent,
  getAttemptSortValue,
  safeArray,
  toNumber,
} from "./resultsHistoryUtils.js";
export const AttemptEntryCard = ({ attempt }) => (
  <article className="rounded-xl border border-[#e5e7eb] bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-950/80">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
          Urinish #{attempt.id ?? "-"}
        </p>
        <p className="mt-1 text-lg font-extrabold text-slate-950 dark:text-white">
          {formatPercent(attempt.percent)}
        </p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {formatNumber(attempt.correctAnswers)} / {formatNumber(attempt.totalQuestions)} to'g'ri javob
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <AttemptStatusBadge tone={attempt.isPassed ? "green" : "red"}>
          {attempt.isPassed ? "O'tgan" : "Yiqilgan"}
        </AttemptStatusBadge>
        {attempt.timeExceeded !== null ? (
          <AttemptStatusBadge tone={attempt.timeExceeded ? "amber" : "blue"}>
            {attempt.timeExceeded ? "Time exceeded" : "In time"}
          </AttemptStatusBadge>
        ) : null}
      </div>
    </div>

    <div className="mt-2.5 grid gap-1.5 sm:grid-cols-3">
      <div className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
          Boshlangan vaqti
        </p>
        <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
          {formatDateTime(attempt.startedAt)}
        </p>
      </div>
      <div className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
          Tugagan vaqti
        </p>
        <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
          {formatDateTime(attempt.finishedAt)}
        </p>
      </div>
      <div className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
          Yaratilgan vaqti
        </p>
        <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
          {formatDateTime(attempt.createdAt)}
        </p>
      </div>
    </div>
  </article>
);

export const RESULT_CARD_TONES = {
  blue: {
    shell:
      "border-[#e5e7eb] bg-white hover:border-[#bfdbfe] dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-blue-500 text-white",
  },
  green: {
    shell:
      "border-[#e5e7eb] bg-white hover:border-[#bbf7d0] dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-emerald-500 text-white",
  },
};

export const buildSectionGroupDetail = (courseGroup) => ({
  mode: "section-group",
  badgeTone: "blue",
  badgeLabel: "Bo'lim kursi",
  title: courseGroup.course.title,
  subtitle:
    buildTeacherNames(courseGroup.course.teachers) === "O'qituvchi biriktirilmagan"
      ? `${courseGroup.category.title} kafedrasi | O'qituvchi biriktirilmagan`
      : `${courseGroup.category.title} kafedrasi | ${buildTeacherNames(courseGroup.course.teachers)}ning kursi`,
  metrics: [
    { label: "Bo'limlar", value: formatNumber(courseGroup.sections.length) },
    { label: "Talabalar", value: formatNumber(courseGroup.studentsCount) },
    { label: "Urinishlar", value: formatNumber(courseGroup.attemptsCount) },
  ],
  items: safeArray(courseGroup.sections).map((sectionGroup) => ({
    id: sectionGroup.section.id || sectionGroup.section.title,
    badgeTone: "blue",
    badgeLabel:
      sectionGroup.section.order !== null ? `Bo'lim ${sectionGroup.section.order}` : "Bo'lim",
    title: sectionGroup.section.title,
    subtitle: `${formatNumber(sectionGroup.studentsCount)} talaba, ${formatNumber(
      sectionGroup.attemptsCount,
    )} urinish`,
    badges: [
      { tone: "green", label: `O'tish ${formatPercent(sectionGroup.quiz.passPercent)}` },
      { tone: "slate", label: `${formatNumber(sectionGroup.quiz.questionsCount)} savol` },
      { tone: "amber", label: `${formatNumber(sectionGroup.quiz.timeLimitMinutes)} min` },
    ],
    students: safeArray(sectionGroup.students),
  })),
});

export const buildCategoryGroupDetail = (categoryGroup) => ({
  mode: "category-group",
  badgeTone: "green",
  badgeLabel: "Kategoriya natijasi",
  title: categoryGroup.category.title,
  subtitle: `${formatNumber(categoryGroup.quizzes.length)} test ko'rinyapti`,
  metrics: [
    { label: "Testlar", value: formatNumber(categoryGroup.quizzes.length) },
    { label: "Talabalar", value: formatNumber(categoryGroup.studentsCount) },
    { label: "Urinishlar", value: formatNumber(categoryGroup.attemptsCount) },
  ],
  items: safeArray(categoryGroup.quizzes).map((quizGroup) => ({
    id: quizGroup.quiz.id || quizGroup.quiz.title,
    badgeTone: "green",
    badgeLabel: "Test",
    title: quizGroup.quiz.title,
    subtitle: quizGroup.quiz.teacher?.fullName || "O'qituvchi ko'rsatilmagan",
    badges: [
      { tone: "green", label: `O'tish ${formatPercent(quizGroup.quiz.passPercent)}` },
      { tone: "slate", label: `${formatNumber(quizGroup.quiz.questionsCount)} savol` },
      { tone: "amber", label: `${formatNumber(quizGroup.quiz.timeLimitMinutes)} min` },
    ],
    students: safeArray(quizGroup.students),
  })),
});

export const sortAttemptsNewestFirst = (attempts) =>
  [...safeArray(attempts)].sort((left, right) => getAttemptSortValue(right) - getAttemptSortValue(left));

export const countPassedAttempts = (groups) =>
  safeArray(groups).reduce(
    (total, group) => total + safeArray(group?.attempts).filter((attempt) => attempt?.isPassed).length,
    0,
  );

export const buildStudentSectionGroupDetail = (courseGroup) => ({
  mode: "student-section-group",
  badgeTone: "blue",
  badgeLabel: "Bo'lim kursi",
  title: courseGroup.course.title,
  subtitle:
    buildTeacherNames(courseGroup.course.teachers) === "O'qituvchi biriktirilmagan"
      ? `${courseGroup.category.title} kafedrasi | O'qituvchi biriktirilmagan`
      : `${courseGroup.category.title} kafedrasi | ${buildTeacherNames(courseGroup.course.teachers)}ning kursi`,
  metrics: [
    { label: "Bo'limlar", value: formatNumber(safeArray(courseGroup.sections).length) },
    { label: "Urinishlar", value: formatNumber(courseGroup.attemptsCount) },
    { label: "O'tilgan", value: formatNumber(countPassedAttempts(courseGroup.sections)) },
  ],
  items: safeArray(courseGroup.sections).map((sectionGroup) => ({
    id: sectionGroup.section.id || sectionGroup.section.title,
    badgeTone: "blue",
    badgeLabel:
      sectionGroup.section.order !== null ? `Bo'lim ${sectionGroup.section.order}` : "Bo'lim",
    title: sectionGroup.section.title,
    subtitle: `So'nggisi: ${formatDateTime(sectionGroup.latestAttemptAt)}`,
    badges: [
      { tone: "green", label: `O'tish ${formatPercent(sectionGroup.quiz.passPercent)}` },
      { tone: "slate", label: `${formatNumber(sectionGroup.quiz.questionsCount)} savol` },
      { tone: "amber", label: `${formatNumber(sectionGroup.quiz.timeLimitMinutes)} min` },
      { tone: "blue", label: `Eng yaxshisi ${formatPercent(sectionGroup.bestPercent)}` },
    ],
    attemptsCount: sectionGroup.attemptsCount,
    attempts: sortAttemptsNewestFirst(sectionGroup.attempts),
    stats: [
      { label: "Urinishlar", value: formatNumber(sectionGroup.attemptsCount) },
      { label: "Eng yaxshisi", value: formatPercent(sectionGroup.bestPercent) },
      { label: "So'nggisi", value: formatDateTime(sectionGroup.latestAttemptAt) },
    ],
  })),
  actionLabel: "Urinishlarni ochish",
  modalLabel: "Urinishlar ko'rinishi",
});

export const buildStudentCategoryGroupDetail = (categoryGroup) => ({
  mode: "student-category-group",
  badgeTone: "green",
  badgeLabel: "Kategoriya natijasi",
  title: categoryGroup.category.title,
  subtitle: `${formatNumber(categoryGroup.quizzes.length)} test ko'rinyapti`,
  metrics: [
    { label: "Testlar", value: formatNumber(safeArray(categoryGroup.quizzes).length) },
    { label: "Urinishlar", value: formatNumber(categoryGroup.attemptsCount) },
    { label: "O'tilgan", value: formatNumber(countPassedAttempts(categoryGroup.quizzes)) },
  ],
  items: safeArray(categoryGroup.quizzes).map((quizGroup) => ({
    id: quizGroup.quiz.id || quizGroup.quiz.title,
    badgeTone: "green",
    badgeLabel: "Test",
    title: quizGroup.quiz.title,
    subtitle: quizGroup.quiz.teacher?.fullName || "O'qituvchi ko'rsatilmagan",
    badges: [
      { tone: "green", label: `O'tish ${formatPercent(quizGroup.quiz.passPercent)}` },
      { tone: "slate", label: `${formatNumber(quizGroup.quiz.questionsCount)} savol` },
      { tone: "amber", label: `${formatNumber(quizGroup.quiz.timeLimitMinutes)} min` },
      { tone: "blue", label: `Eng yaxshisi ${formatPercent(quizGroup.bestPercent)}` },
    ],
    attemptsCount: quizGroup.attemptsCount,
    attempts: sortAttemptsNewestFirst(quizGroup.attempts),
    stats: [
      { label: "Urinishlar", value: formatNumber(quizGroup.attemptsCount) },
      { label: "Eng yaxshisi", value: formatPercent(quizGroup.bestPercent) },
      { label: "So'nggisi", value: formatDateTime(quizGroup.latestAttemptAt) },
    ],
  })),
  actionLabel: "Urinishlarni ochish",
  modalLabel: "Urinishlar ko'rinishi",
});

export const ResultsOverviewCard = ({ detail, onOpen }) => {
  const tone = RESULT_CARD_TONES[detail.badgeTone] ?? RESULT_CARD_TONES.blue;

  return (
    <button
      type="button"
      onClick={() => onOpen(detail)}
      className={`group flex h-full flex-col rounded-xl border p-3.5 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${tone.shell}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <AttemptStatusBadge tone={detail.badgeTone}>{detail.badgeLabel}</AttemptStatusBadge>
          <h3 className="mt-2.5 line-clamp-2 text-lg font-bold text-[#1f2937] dark:text-white">
            {detail.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[#64748b] dark:text-slate-300">
            {detail.subtitle}
          </p>
        </div>

        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone.icon}`}>
          <AcademicCapIcon className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {detail.metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/70"
          >
            <p className="text-[10px] font-semibold text-[#64748b] dark:text-slate-400">
              {metric.label}
            </p>
            <p className="mt-1 text-base font-bold text-[#1f2937] dark:text-white">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#eef2f7] pt-3 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
        <span>{formatNumber(detail.items.length)} blok mavjud</span>
        <span className="transition-transform duration-300 group-hover:translate-x-1">
          {detail.actionLabel ?? "Talaba urinishlari"}
        </span>
      </div>
    </button>
  );
};

export const DetailStudentCard = ({ studentEntry, defaultOpen = false }) => {
  const progressWidth = Math.max(8, Math.min(100, toNumber(studentEntry.bestPercent)));

  return (
    <details
      open={defaultOpen}
      className="group/student rounded-xl border border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-950/72"
    >
      <summary className="list-none cursor-pointer p-2.5 sm:p-3 [&::-webkit-details-marker]:hidden">
        <div className="grid gap-2 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.45fr)_minmax(0,0.9fr)_minmax(0,0.95fr)_auto] xl:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-extrabold text-slate-950 dark:text-white">
                {studentEntry.student.fullName}
              </p>
              <AttemptStatusBadge tone="slate">
                {studentEntry.student.hemisId || "HEMIS yo'q"}
              </AttemptStatusBadge>
              <AttemptStatusBadge tone="blue">
                {studentEntry.student.group.name || "Guruh biriktirilmagan"}
              </AttemptStatusBadge>
            </div>
          </div>

          <div className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                Urinishlar
              </p>
              <p className="mt-1 text-base font-extrabold text-slate-950 dark:text-white">
                {formatNumber(studentEntry.attemptsCount)}
              </p>
          </div>

          <div className="min-w-[10rem] rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                Eng yaxshi foiz
              </p>
              <div className="mt-1 flex items-center gap-2.5">
                <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                  {formatPercent(studentEntry.bestPercent)}
                </p>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500"
                    style={{ width: `${progressWidth}%` }}
                  />
                </div>
              </div>
          </div>

          <div className="rounded-lg border border-[#eef2f7] bg-[#fbfcfe] px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400">
                So'nggisi
              </p>
              <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                {formatDateTime(studentEntry.latestAttemptAt)}
              </p>
          </div>

          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#dbe3ee] bg-white text-slate-700 transition group-open/student:rotate-180 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            <ChevronDownIcon className="h-5 w-5" />
          </div>
        </div>
      </summary>

      <div className="border-t border-[#eef2f7] px-2.5 pb-2.5 pt-2.5 dark:border-slate-800 sm:px-3 sm:pb-3 sm:pt-2.5">
        {studentEntry.attempts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#dbe3ee] bg-[#fbfcfe] px-3 py-6 text-center text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            Urinishlar topilmadi
          </div>
        ) : (
          <div className="space-y-2">
            {studentEntry.attempts.map((attempt, index) => (
              <AttemptEntryCard
                key={
                  attempt.id ??
                  `${studentEntry.student.id || studentEntry.student.hemisId || "attempt"}-${index}`
                }
                attempt={attempt}
              />
            ))}
          </div>
        )}
      </div>
    </details>
  );
};

