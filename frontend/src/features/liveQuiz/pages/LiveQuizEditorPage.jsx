import {
  ArrowPathIcon,
  CheckCircleIcon,
  RocketLaunchIcon,
} from "@heroicons/react/24/outline";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { LiveQuizBuilder, createEmptyQuestion } from "../components/LiveQuizBuilder.jsx";
import { LiveQuizPanel } from "../components/LiveQuizCards.jsx";
import {
  LiveQuizErrorState,
  LiveQuizLoadingScreen,
} from "../components/LiveQuizStates.jsx";
import liveQuizApi, {
  buildLiveQuizQuestionPayload,
} from "../services/liveQuizApi.js";
import {
  normalizeLiveQuizSubject,
  normalizeLiveQuizTemplate,
  safeArray,
} from "../utils/liveQuizNormalizers.js";
import { cn } from "../utils/liveQuizFormatters.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonPrimaryClass,
  liveQuizButtonSecondaryClass,
  liveQuizHeadingClass,
  liveQuizInputClass,
  liveQuizMutedClass,
  liveQuizSoftCardClass,
} from "../utils/liveQuizStyles.js";

const createDefaultValues = () => ({
  title: "",
  description: "",
  categoryId: "",
  isActive: true,
  questions: [createEmptyQuestion()],
});

const mapQuizToFormValues = (quiz) => ({
  title: quiz.title,
  description: quiz.description,
  categoryId: String(quiz.categoryId || ""),
  isActive: Boolean(quiz.isActive),
  questions:
    quiz.questions.length > 0
      ? quiz.questions.map((question) => ({
          id: question.id,
          text: question.text,
          timeLimitSeconds: question.timeLimitSeconds,
          imageUrl: question.imageUrl || "",
          imagePreview: "",
          imageFile: null,
          removeImage: false,
          choices:
            question.choices.length > 0
              ? question.choices.map((choice) => ({
                  id: choice.id,
                  text: choice.text,
                  isCorrect: Boolean(choice.isCorrect),
                }))
              : createEmptyQuestion().choices,
        }))
      : [createEmptyQuestion()],
});

const sanitizeFormValues = (values) => {
  return {
    title: String(values.title ?? "").trim(),
    description: String(values.description ?? "").trim(),
    categoryId: Number(values.categoryId),
    isActive: Boolean(values.isActive),
    questions: safeArray(values.questions).map((question) => ({
      id: question.id ?? null,
      text: String(question.text ?? "").trim(),
      timeLimitSeconds: Number(question.timeLimitSeconds ?? 20),
      imageUrl: question.imageUrl || "",
      imagePreview: question.imagePreview || "",
      imageFile: question.imageFile || null,
      removeImage: Boolean(question.removeImage),
      choices: safeArray(question.choices)
        .map((choice) => ({
          id: choice.id ?? null,
          text: String(choice.text ?? "").trim(),
          isCorrect: Boolean(choice.isCorrect),
        }))
        .filter((choice) => choice.text),
    })),
  };
};

const validateBuilder = (values) => {
  const issues = [];

  if (!values.title) issues.push("Test sarlavhasi majburiy.");
  if (!values.categoryId) issues.push("Fan tanlang.");
  if (values.questions.length === 0) issues.push("Kamida 1 ta savol bo'lishi kerak.");

  values.questions.forEach((question, index) => {
    if (!question.text) {
      issues.push(`Savol ${index + 1}: matn kiritilmagan.`);
    }

    if (!Number.isFinite(question.timeLimitSeconds) || question.timeLimitSeconds < 5) {
      issues.push(`Savol ${index + 1}: vaqt limiti noto'g'ri.`);
    }

    if (question.choices.length < 2) {
      issues.push(`Savol ${index + 1}: kamida 2 ta variant kerak.`);
    }

    const correctCount = question.choices.filter((choice) => choice.isCorrect).length;
    if (correctCount !== 1) {
      issues.push(`Savol ${index + 1}: aynan 1 ta to'g'ri variant bo'lishi kerak.`);
    }
  });

  return issues;
};

export default function LiveQuizEditorPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { quizId } = useParams();
  const isEditMode = Boolean(quizId);

  const subjectsQuery = useQuery({
    queryKey: ["liveQuizSubjects"],
    queryFn: async () =>
      safeArray((await liveQuizApi.getSubjects()).data).map(normalizeLiveQuizSubject),
    staleTime: Infinity,
  });

  const quizQuery = useQuery({
    queryKey: ["liveQuizTemplate", quizId],
    enabled: isEditMode,
    queryFn: async () => normalizeLiveQuizTemplate((await liveQuizApi.getLiveQuiz(quizId)).data),
  });

  const form = useForm({
    defaultValues: createDefaultValues(),
  });

  const { control, register, handleSubmit, reset, setValue } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "questions",
  });

  useEffect(() => {
    if (!quizQuery.data) return;
    reset(mapQuizToFormValues(quizQuery.data));
  }, [quizQuery.data, reset]);

  const saveMutation = useMutation({
    mutationFn: async (rawValues) => {
      const values = sanitizeFormValues(rawValues);
      const issues = validateBuilder(values);

      if (issues.length > 0) {
        throw new Error(issues[0]);
      }

      const quizPayload = {
        title: values.title,
        description: values.description,
        category: values.categoryId,
        is_active: values.isActive,
      };

      const quizResponse = isEditMode
        ? await liveQuizApi.updateLiveQuiz(quizId, quizPayload)
        : await liveQuizApi.createLiveQuiz(quizPayload);

      const nextQuizId = quizResponse.data?.id ?? Number(quizId);
      const existingQuestions = safeArray(quizQuery.data?.questions);
      const nextQuestionIds = new Set(values.questions.map((question) => question.id).filter(Boolean));

      for (const oldQuestion of existingQuestions) {
        if (oldQuestion.id && !nextQuestionIds.has(oldQuestion.id)) {
          await liveQuizApi.deleteQuestion(oldQuestion.id);
        }
      }

      for (const question of values.questions) {
        const questionPayload = buildLiveQuizQuestionPayload(question, nextQuizId);

        if (question.id) {
          await liveQuizApi.updateQuestion(question.id, questionPayload);
          continue;
        }

        await liveQuizApi.createQuestion(questionPayload);
      }

      return nextQuizId;
    },
    onSuccess: async (nextQuizId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["liveQuizTemplates"] }),
        queryClient.invalidateQueries({ queryKey: ["liveQuizTemplate", String(nextQuizId)] }),
      ]);

      toast.success(
        isEditMode ? "Jonli test yangilandi." : "Jonli test yaratildi.",
      );
      navigate(`/live-quiz/${nextQuizId}/host`);
    },
    onError: (error) => {
      toast.error(error.message || "Test saqlanmadi.");
    },
  });

  if (subjectsQuery.isLoading || (isEditMode && quizQuery.isLoading)) {
    return (
      <LiveQuizLoadingScreen
        title={isEditMode ? "Test tahrir uchun yuklanmoqda" : "Yig'uvchi tayyorlanmoqda"}
        description="Fanlar va test yig'uvchi ma'lumotlari olinmoqda."
      />
    );
  }

  if (subjectsQuery.isError || (isEditMode && quizQuery.isError)) {
    return (
      <LiveQuizErrorState
        title="Yig'uvchi yuklanmadi"
        description={
          subjectsQuery.error?.message ||
          quizQuery.error?.message ||
          "Yaratish yoki tahrirlash sahifasi ochilmadi."
        }
        onAction={() => {
          void subjectsQuery.refetch();
          void quizQuery.refetch();
        }}
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => saveMutation.mutate(values))}
      className="space-y-6"
    >
      <LiveQuizPanel
        badge={isEditMode ? "Tahrirlash rejimi" : "Yaratish rejimi"}
        title={isEditMode ? "Jonli testni tahrirlash" : "Yangi jonli test yaratish"}
        subtitle="Yig'uvchi jonli test tizimi uchun moslangan. Har bir savolda variantlarning to'liq ro'yxati yuboriladi."
        aside={
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className={liveQuizButtonPrimaryClass}
          >
            {saveMutation.isPending ? (
              <ArrowPathIcon className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircleIcon className="h-4 w-4" />
            )}
            {isEditMode ? "O'zgarishlarni saqlash" : "Yaratish va host qilish"}
          </button>
        }
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.75fr)]">
          <div className="space-y-4">
            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Fan
              </span>
              <select
                {...register("categoryId", { required: true })}
                className={cn(liveQuizInputClass, "mt-2 rounded-[1.4rem] px-4 py-4")}
              >
                <option value="">Fan tanlang</option>
                {subjectsQuery.data.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Test sarlavhasi
              </span>
              <input
                {...register("title", { required: true })}
                className={cn(liveQuizInputClass, "mt-2 rounded-[1.4rem] px-4 py-4")}
                placeholder="Matematika bellashuvi"
              />
            </label>

            <label className="block">
              <span className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Tavsif
              </span>
              <textarea
                rows={4}
                {...register("description")}
                className={cn(liveQuizInputClass, "mt-2 rounded-[1.4rem] px-4 py-4")}
                placeholder="7-sinf jonli o'yini..."
              />
            </label>
          </div>

          <div className="space-y-4">
            <div className={cn(liveQuizSoftCardClass, "rounded-[1.7rem] p-5")}>
              <p className={cn("text-[10px] font-extrabold", liveQuizMutedClass)}>
                Chop etish holati
              </p>
              <label className="mt-4 flex items-center justify-between gap-4 rounded-[1.25rem] border border-slate-200 bg-white/78 px-4 py-4 shadow-[0_10px_24px_rgba(148,163,184,0.08)] dark:border-slate-700/80 dark:bg-slate-900/78 dark:shadow-[0_10px_24px_rgba(2,6,23,0.16)]">
                <div>
                  <p className={cn("text-sm font-semibold", liveQuizHeadingClass)}>Testni faol qilish</p>
                  <p className={cn("mt-1 text-sm", liveQuizBodyClass)}>
                    Host panelida ishlatish uchun shablon faol bo'ladi.
                  </p>
                </div>
                <input
                  type="checkbox"
                  {...register("isActive")}
                  className="h-5 w-5 rounded border-slate-300 bg-white text-sky-600 dark:border-slate-600 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className={cn(liveQuizAccentCardClass, "rounded-[1.7rem] p-5")}>
              <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300">
                Saqlash oqimi
              </p>
              <div className={cn("mt-4 space-y-3 text-sm leading-6", liveQuizBodyClass)}>
                <p>1. Jonli test shabloni yaratiladi yoki yangilanadi.</p>
                <p>2. Har bir savol alohida jonli test savoli endpointiga yuboriladi.</p>
                <p>3. Saqlangach boshqaruv tayyorlash sahifasi ochiladi.</p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/live-quiz")}
                className={cn(liveQuizButtonSecondaryClass, "mt-5")}
              >
                <RocketLaunchIcon className="h-4 w-4" />
                Dashboard
              </button>
            </div>
          </div>
        </div>
      </LiveQuizPanel>

      <LiveQuizPanel
        badge="Savollar to'plami"
        title="Savollar va variantlar"
        subtitle="Test tarkibini tuzuvchi orqali boshqaring."
      >
        <LiveQuizBuilder
          control={control}
          register={register}
          setValue={setValue}
          questionFields={fields}
          appendQuestion={append}
          removeQuestion={remove}
          disabled={saveMutation.isPending}
        />
      </LiveQuizPanel>
    </form>
  );
}


