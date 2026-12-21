import { useCallback, useContext, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useGetCategoryQuizzes } from "../../../../Hooks/useGetCategoryQuizzes";
import { MyTestContext } from "../../../../Context/Test/TestContext";
import { QuizListSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";
import QuizCard from "./components/QuizCard.jsx";
import QuizEmptyState from "./components/QuizEmptyState.jsx";
import {
  canStartQuizByUiRule,
  clearStoredSession,
  normalizeList,
} from "./quizUtils.js";

function Quiz() {
  const navigate = useNavigate();
  const { dispatch } = useContext(MyTestContext);

  const quizQuery = useGetCategoryQuizzes();
  const quizzes = useMemo(() => normalizeList(quizQuery.data), [quizQuery.data]);

  const openQuizSession = useCallback(
    (quiz) => {
      const canStart = canStartQuizByUiRule(quiz);
      if (!canStart) {
        toast.error(quiz?.blocked_reason || "Bu testni hozir boshlash mumkin emas.");
        return;
      }

      clearStoredSession();

      dispatch({
        type: "setValue",
        payload: {
          mode: "category",
          quiz_id: quiz.id,
          title: quiz?.title || "Test",
          course_title: quiz?.category?.title || "Kategoriya testi",
          pass_percent: quiz?.pass_percent ?? null,
          time_limit_minutes: quiz?.time_limit_minutes ?? null,
          available_until: quiz?.available_until ?? null,
          returnPath: "/quiz",
          contextLabel: "Test",
          primaryLabel: "Testga qaytish",
        },
      });

      navigate("/test");
    },
    [dispatch, navigate],
  );

  useEffect(() => {
    clearStoredSession();
  }, []);

  if (quizQuery.isLoading) {
    return <QuizListSkeleton />;
  }

  if (quizQuery.isError) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-transparent px-4">
        <p className="text-center font-semibold text-red-500">
          Xatolik: {quizQuery.error?.message || "Quizlar olinmadi"}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-transparent text-slate-900 transition-colors duration-300 dark:text-slate-100">
      <div className="app-shell app-shell-gutter py-5">
        {quizzes.length === 0 ? (
          <QuizEmptyState />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {quizzes.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                isStarting={false}
                isSubmittingDisabled={false}
                onStart={openQuizSession}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Quiz;
