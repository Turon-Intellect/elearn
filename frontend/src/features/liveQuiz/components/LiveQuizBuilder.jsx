import {
  PhotoIcon,
  PlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { useFieldArray, useWatch } from "react-hook-form";
import { cn, resolveLiveQuizMediaUrl } from "../utils/liveQuizFormatters.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonDangerClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSecondaryClass,
  liveQuizHeadingClass,
  liveQuizInputClass,
  liveQuizMiniCardClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

const createEmptyChoice = (order = 1) => ({
  text: "",
  isCorrect: order === 1,
});

export const createEmptyQuestion = () => ({
  id: null,
  text: "",
  timeLimitSeconds: 20,
  imageUrl: "",
  imagePreview: "",
  imageFile: null,
  removeImage: false,
  choices: [
    createEmptyChoice(1),
    createEmptyChoice(2),
    createEmptyChoice(3),
    createEmptyChoice(4),
  ],
});

const TIME_OPTIONS = [10, 15, 20, 30, 45, 60, 90];

function QuestionEditor({
  control,
  register,
  setValue,
  questionIndex,
  onRemoveQuestion,
  canRemoveQuestion,
  disabled,
}) {
  const choicesPath = `questions.${questionIndex}.choices`;
  const questionPath = `questions.${questionIndex}`;
  const question = useWatch({
    control,
    name: questionPath,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: choicesPath,
  });

  const imageSrc =
    question?.imagePreview || resolveLiveQuizMediaUrl(question?.imageUrl) || null;

  const markCorrectChoice = (choiceIndex) => {
    const nextChoices = (question?.choices ?? []).map((choice, index) => ({
      ...choice,
      isCorrect: index === choiceIndex,
    }));

    setValue(choicesPath, nextChoices, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleImageSelect = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setValue(`${questionPath}.imageFile`, file, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue(`${questionPath}.removeImage`, false, { shouldDirty: true });
    setValue(`${questionPath}.imagePreview`, URL.createObjectURL(file), {
      shouldDirty: true,
    });
  };

  const clearImage = () => {
    setValue(`${questionPath}.imageFile`, null, { shouldDirty: true });
    setValue(`${questionPath}.imagePreview`, "", { shouldDirty: true });
    setValue(`${questionPath}.imageUrl`, "", { shouldDirty: true });
    setValue(`${questionPath}.removeImage`, true, { shouldDirty: true });
  };

  return (
    <article className={cn(liveQuizSoftCardClass, "rounded-[1.8rem] p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
            Savol {questionIndex + 1}
          </p>
          <h3 className={cn("mt-2 text-xl font-extrabold", liveQuizHeadingClass)}>Savol yig'uvchisi</h3>
        </div>

        <button
          type="button"
          onClick={onRemoveQuestion}
          disabled={!canRemoveQuestion || disabled}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-extrabold transition",
            canRemoveQuestion && !disabled
              ? liveQuizButtonDangerClass
              : "cursor-not-allowed rounded-full border border-slate-200 bg-white/70 px-4 py-2 text-slate-400 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-500",
          )}
        >
          <TrashIcon className="h-4 w-4" />
          O'chirish
        </button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="space-y-4">
          <label className="block">
            <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
              Savol matni
            </span>
            <textarea
              rows={4}
              disabled={disabled}
              {...register(`${questionPath}.text`, {
                required: "Savol matni kiritilishi shart.",
              })}
              className={cn(liveQuizInputClass, "mt-2 rounded-[1.4rem] px-4 py-4")}
              placeholder="Savol matnini kiriting..."
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Vaqt limiti
              </span>
              <select
                disabled={disabled}
                {...register(`${questionPath}.timeLimitSeconds`, {
                  valueAsNumber: true,
                  min: 5,
                })}
                className={cn(liveQuizInputClass, "mt-2 rounded-[1.3rem] px-4 py-3")}
              >
                {TIME_OPTIONS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} soniya
                  </option>
                ))}
              </select>
            </label>

            <div className={cn(liveQuizMiniCardClass, "rounded-[1.4rem] p-4")}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                    Rasm
                  </p>
                  <p className={cn("mt-2 text-sm", liveQuizBodyClass)}>
                    Savol uchun ixtiyoriy rasm yuklash.
                  </p>
                </div>
                <label className={cn(liveQuizButtonSecondaryClass, "cursor-pointer px-4 py-2")}>
                  <PhotoIcon className="h-4 w-4" />
                  Yuklash
                  <input
                    type="file"
                    accept="image/*"
                    disabled={disabled}
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                </label>
              </div>

              {imageSrc ? (
                <div className="mt-4 space-y-3">
                  <img
                    src={imageSrc}
                    alt="Savol ko'rinishi"
                    className="h-40 w-full rounded-[1.2rem] object-cover"
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={clearImage}
                    className={cn(liveQuizButtonDangerClass, "px-4 py-2")}
                  >
                    <TrashIcon className="h-4 w-4" />
                    Rasmni olib tashlash
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className={cn(liveQuizAccentCardClass, "rounded-[1.4rem] p-4")}>
          <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300">
            Tekshiruv
          </p>
          <div className={cn("mt-4 space-y-3 text-sm leading-6", liveQuizBodyClass)}>
            <p>Kamida 2 ta variant bo'lishi kerak.</p>
            <p>Aynan 1 ta variant to'g'ri deb belgilanishi kerak.</p>
            <p>Vaqt limit soniyada yuboriladi.</p>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
            Variantlar
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => append(createEmptyChoice(fields.length + 1))}
            className={cn(liveQuizButtonSecondaryClass, "px-4 py-2")}
          >
            <PlusIcon className="h-4 w-4" />
            Variant qo'shish
          </button>
        </div>

        <div className="space-y-3">
          {fields.map((field, choiceIndex) => {
            const isCorrect = Boolean(question?.choices?.[choiceIndex]?.isCorrect);

            return (
              <div
                key={field.id}
                className={cn(
                  "grid gap-3 rounded-[1.35rem] border p-3 md:grid-cols-[auto_minmax(0,1fr)_auto]",
                  isCorrect
                    ? "border-emerald-200 bg-emerald-500/10 shadow-[0_14px_28px_rgba(16,185,129,0.1)] dark:border-emerald-500/30 dark:bg-emerald-500/12"
                    : "border-slate-200 bg-white/82 shadow-[0_12px_24px_rgba(148,163,184,0.1)] dark:border-slate-700/80 dark:bg-slate-900/82 dark:shadow-[0_12px_24px_rgba(2,6,23,0.18)]",
                )}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => markCorrectChoice(choiceIndex)}
                  className={cn(
                    "inline-flex min-h-12 items-center justify-center rounded-[1rem] px-4 text-[11px] font-extrabold transition",
                    isCorrect
                      ? "bg-emerald-500/18 text-emerald-700 dark:bg-emerald-500/16 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                  )}
                >
                  {isCorrect ? "To'g'ri" : "To'g'ri deb belgilash"}
                </button>

                <input
                  disabled={disabled}
                  {...register(`${choicesPath}.${choiceIndex}.text`, {
                    required: "Variant matni bo'sh bo'lmasin.",
                  })}
                  className={cn(liveQuizInputClass, "rounded-[1rem] px-4 py-3")}
                  placeholder={`Variant ${choiceIndex + 1}`}
                />

                <button
                  type="button"
                  disabled={disabled || fields.length <= 2}
                  onClick={() => remove(choiceIndex)}
                  className={cn(
                    "inline-flex min-h-12 items-center justify-center rounded-[1rem] px-4 text-[11px] font-extrabold transition",
                    fields.length > 2 && !disabled
                      ? "bg-rose-500/10 text-rose-600 hover:bg-rose-500/16 dark:bg-rose-500/12 dark:text-rose-300 dark:hover:bg-rose-500/18"
                      : "cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500",
                  )}
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}

export function LiveQuizBuilder({
  control,
  register,
  setValue,
  questionFields,
  appendQuestion,
  removeQuestion,
  disabled,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
            Test tarkibi
          </p>
          <h2 className={cn("mt-2 text-2xl font-extrabold", liveQuizHeadingClass)}>
            Savol yig'uvchisi
          </h2>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => appendQuestion(createEmptyQuestion())}
          className={liveQuizButtonPrimaryClass}
        >
          <PlusIcon className="h-4 w-4" />
          Savol qo'shish
        </button>
      </div>

      {questionFields.map((field, questionIndex) => (
        <QuestionEditor
          key={field.id}
          control={control}
          register={register}
          setValue={setValue}
          questionIndex={questionIndex}
          disabled={disabled}
          canRemoveQuestion={questionFields.length > 1}
          onRemoveQuestion={() => removeQuestion(questionIndex)}
        />
      ))}
    </div>
  );
}


