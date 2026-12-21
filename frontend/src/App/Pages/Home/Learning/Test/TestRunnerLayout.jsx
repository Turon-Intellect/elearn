import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentTextIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/solid";
import CourseQuizResultModal from "./CourseQuizResultModal.jsx";
import { formatSeconds, getOptionLabel } from "./testUtils.js";

export default function TestRunnerLayout({
  answeredCount,
  answeredPercent,
  contextLabel,
  courseTitle,
  currentQuestion,
  currentQuestionIndex,
  handleReturnToOrigin,
  handleSelectAnswer,
  handleSubmit,
  isSubmitting,
  passPercent,
  primaryLabel,
  readingProgress,
  remainingSeconds,
  resultData,
  selectedAnswer,
  setCurrentQuestionIndex,
  showModal,
  testTitle,
  totalQuestions,
  unansweredCount,
}) {
  const isLastQuestion = currentQuestionIndex === totalQuestions - 1;

  return (
    <div className="min-h-screen h-[100dvh] overflow-hidden bg-transparent text-slate-900 dark:text-slate-100">
      <div className="mx-auto flex h-full max-w-6xl flex-col px-3 py-2 sm:px-4 lg:px-5">
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReturnToOrigin}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            {primaryLabel}
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[11px] font-extrabold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <ShieldCheckIcon className="h-4 w-4" />
              {contextLabel}
            </span>

            {remainingSeconds !== null ? (
              <span
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold ${
                  remainingSeconds <= 60
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                    : "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                }`}
              >
                <ClockIcon className="h-4 w-4" />
                {formatSeconds(remainingSeconds)}
              </span>
            ) : null}
          </div>
        </div>

        <section className="flex min-h-0 flex-1 overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-h-0 flex-1 flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-h-0 flex flex-1 flex-col">
              <div className="shrink-0 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-3xl min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                      {courseTitle}
                    </p>
                    <h1 className="mt-2 text-xl font-extrabold text-slate-950 dark:text-white sm:text-2xl">
                      {testTitle}
                    </h1>
                    <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">
                      Savollar ketma-ket ko'rsatiladi. Har savolda bitta variant tanlang va
                      oxirida testni yakunlang.
                    </p>
                  </div>

                  <div
                    className="grid w-full grid-cols-2 gap-2 sm:max-w-88"
                    title={`${answeredCount} javob, ${unansweredCount} qolgan${
                      passPercent != null ? `. O'tish talabi: ${passPercent}%` : ""
                    }`}
                  >
                    <CompactMetaCard
                      label="Bajarilish"
                      value={`${answeredPercent}%`}
                      accentClass="bg-slate-900 dark:bg-slate-100"
                    />
                    <CompactMetaCard
                      label="Javoblar"
                      value={`${answeredCount}/${totalQuestions}`}
                      accentClass="bg-blue-600"
                    />
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex-1 px-4 py-4 sm:px-5">
                <div className="flex h-full min-h-0 flex-col">
                  <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                      <DocumentTextIcon className="h-4 w-4" />
                      Savol {currentQuestionIndex + 1} / {totalQuestions}
                    </div>

                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 sm:text-sm">
                      O'qish progressi: {readingProgress}%
                    </p>
                  </div>

                  <div className="shrink-0 rounded-[1.4rem] border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/60">
                    <h2 className="text-lg font-extrabold leading-snug text-slate-950 dark:text-white sm:text-xl lg:text-2xl">
                      {currentQuestion?.question}
                    </h2>
                  </div>

                  <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
                    <div className="grid gap-3 xl:grid-cols-2">
                      {currentQuestion?.options?.map((option, index) => {
                        const isSelected = selectedAnswer === option.answer_value;

                        return (
                          <button
                            key={`${currentQuestion.id}-${option.answer_value}`}
                            type="button"
                            onClick={() => handleSelectAnswer(currentQuestion.id, option.answer_value)}
                            disabled={isSubmitting}
                            className={`flex items-start gap-3 rounded-[1.25rem] border px-4 py-3.5 text-left transition-colors sm:py-4 ${
                              isSelected
                                ? "border-slate-900 bg-slate-100 text-slate-950 dark:border-slate-100 dark:bg-slate-800 dark:text-slate-100"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                            } ${isSubmitting ? "cursor-not-allowed opacity-70" : ""}`}
                          >
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-extrabold ${
                                isSelected
                                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950"
                                  : "border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {getOptionLabel(index)}
                            </span>

                            <span className="min-w-0 flex-1 pt-0.5 text-sm font-semibold leading-6 sm:text-[15px]">
                              {option.text}
                            </span>

                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                                isSelected
                                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950"
                                  : "border-slate-300 text-transparent dark:border-slate-600"
                              }`}
                            >
                              <CheckCircleIcon className="h-4 w-4" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5 xl:hidden">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {unansweredCount === 0
                      ? "Barcha savollarga javob berildi. Testni yakunlash mumkin."
                      : `${unansweredCount} ta savol hali javobsiz.`}
                  </p>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      disabled={currentQuestionIndex === 0 || isSubmitting}
                      onClick={() => setCurrentQuestionIndex((previousIndex) => previousIndex - 1)}
                      className="inline-flex items-center justify-center rounded-[1rem] border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Orqaga
                    </button>

                    {isLastQuestion ? (
                      <button
                        type="button"
                        onClick={() => void handleSubmit(false)}
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center rounded-[1rem] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                      >
                        {isSubmitting ? "Yuborilmoqda..." : "Testni yakunlash"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setCurrentQuestionIndex((previousIndex) => previousIndex + 1)}
                        className="inline-flex items-center justify-center rounded-[1rem] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                      >
                        {selectedAnswer ? "Keyingi savol" : "Savolni o'tkazish"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <aside className="hidden min-h-0 border-l border-slate-200 dark:border-slate-800 xl:flex xl:flex-col">
              <div className="border-b border-slate-200 px-4 py-4 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Test holati
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {unansweredCount === 0
                    ? "Barcha savollar tayyor. Testni yakunlash mumkin."
                    : `${unansweredCount} ta savol hali javobsiz.`}
                </p>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                <SideCard
                  label="Joriy savol"
                  value={`${currentQuestionIndex + 1}/${totalQuestions}`}
                />
                <SideCard label="Javob berildi" value={answeredCount} tone="blue" />
                <SideCard label="Javobsiz" value={unansweredCount} tone="amber" />
                {passPercent != null ? (
                  <SideCard label="O'tish talabi" value={`${passPercent}%`} tone="emerald" />
                ) : null}
                {remainingSeconds !== null ? (
                  <SideCard
                    label="Qolgan vaqt"
                    value={formatSeconds(remainingSeconds)}
                    tone={remainingSeconds <= 60 ? "rose" : "slate"}
                  />
                ) : null}
              </div>

              <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-800">
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={currentQuestionIndex === 0 || isSubmitting}
                    onClick={() => setCurrentQuestionIndex((previousIndex) => previousIndex - 1)}
                    className="inline-flex items-center justify-center rounded-[1rem] border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Orqaga
                  </button>

                  {isLastQuestion ? (
                    <button
                      type="button"
                      onClick={() => void handleSubmit(false)}
                      disabled={isSubmitting}
                      className="inline-flex items-center justify-center rounded-[1rem] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                    >
                      {isSubmitting ? "Yuborilmoqda..." : "Testni yakunlash"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setCurrentQuestionIndex((previousIndex) => previousIndex + 1)}
                      className="inline-flex items-center justify-center rounded-[1rem] bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                    >
                      {selectedAnswer ? "Keyingi savol" : "Savolni o'tkazish"}
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>
        </section>
      </div>

      <CourseQuizResultModal
        open={showModal}
        result={resultData}
        passPercent={passPercent}
        contextLabel={contextLabel}
        title={testTitle}
        primaryLabel={primaryLabel}
        onClose={handleReturnToOrigin}
        onPrimaryAction={handleReturnToOrigin}
      />
    </div>
  );
}

function CompactMetaCard({ label, value, accentClass }) {
  return (
    <div className="rounded-[1rem] border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950">
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${accentClass}`} />
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
      </div>
      <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
        {value}
      </p>
    </div>
  );
}

function SideCard({ label, value, tone = "slate" }) {
  const toneClasses = {
    slate: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950",
    blue: "border-blue-200 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10",
    emerald: "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10",
    amber: "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10",
    rose: "border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10",
  };

  return (
    <div className={`rounded-[1rem] border px-3.5 py-3 ${toneClasses[tone]}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-lg font-extrabold text-slate-950 dark:text-white">
        {value}
      </p>
    </div>
  );
}
