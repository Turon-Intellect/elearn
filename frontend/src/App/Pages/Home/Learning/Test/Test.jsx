import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { MyTestContext } from "../../../../../Context/Test/TestContext";
import { useSubmitCategoryQuiz } from "../../../../../Hooks/useSubmitCategoryQuiz";
import { TestSkeleton } from "../../../../Companents/Skeleton/Skeleton.jsx";
import EmptyTestState from "./EmptyTestState.jsx";
import TestRunnerLayout from "./TestRunnerLayout.jsx";
import useExamSecurity from "../../../../../Hooks/useExamSecurity.js";
import ExamSecurityGate from "../../../../Companents/Security/ExamSecurityGate.jsx";
import {
  VALID_ANSWER_VALUES,
  clampPercent,
  createShuffledQuestions,
  extractErrorMessage,
  normalizeResultPayload,
  resolveEndTimeMs,
  resolveStartedAtMs,
  resolveTimeLimitMinutes,
} from "./testUtils.js";

const api = import.meta.env.VITE_API_URL;

function Test() {
  const { state: testData, dispatch } = useContext(MyTestContext);
  const navigate = useNavigate();
  const submitCategoryQuizMutation = useSubmitCategoryQuiz();
  const didAutoSubmitRef = useRef(false);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [shuffledQuestions, setShuffledQuestions] = useState([]);
  const [resultData, setResultData] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sessionStartedAtMs, setSessionStartedAtMs] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(null);

  const isCategoryMode = testData?.mode === "category";
  const contextLabel = testData?.contextLabel || (isCategoryMode ? "Quiz" : "Kurs testi");
  const primaryLabel = testData?.primaryLabel || (isCategoryMode ? "Quizga qaytish" : "Kursga qaytish");
  const testTitle = testData?.title || "Mavzu bo'yicha test";
  const courseTitle =
    testData?.course_title || testData?.course?.title || (isCategoryMode ? "Kategoriya quizi" : "Kurs testi");
  const passPercent = Number.isFinite(Number(testData?.pass_percent))
    ? clampPercent(testData?.pass_percent)
    : null;
  const timeLimitMinutes = resolveTimeLimitMinutes(testData);
  const totalQuestions = shuffledQuestions.length;
  const security = useExamSecurity({ active: totalQuestions > 0 && !showModal, resource: {
    type: isCategoryMode ? "category_quiz" : "section_quiz", id: testData?.quiz_id ?? testData?.id ?? testData?.section_id,
  } });
  const answeredCount = shuffledQuestions.reduce((count, question) => {
    const answerValue = String(answers[question.id] ?? "");
    return VALID_ANSWER_VALUES.includes(answerValue) ? count + 1 : count;
  }, 0);
  const unansweredCount = Math.max(totalQuestions - answeredCount, 0);
  const answeredPercent = totalQuestions ? clampPercent((answeredCount / totalQuestions) * 100) : 0;
  const currentQuestion = shuffledQuestions[currentQuestionIndex] || null;
  const selectedAnswer = currentQuestion ? String(answers[currentQuestion.id] ?? "") : "";
  const readingProgress = totalQuestions
    ? clampPercent(((currentQuestionIndex + 1) / totalQuestions) * 100)
    : 0;

  const handleReturnToOrigin = useCallback(() => {
    dispatch({ type: "clear" });

    if (testData?.returnPath) {
      navigate(testData.returnPath, { replace: true });
      return;
    }

    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate("/", { replace: true });
  }, [dispatch, navigate, testData?.returnPath]);

  useEffect(() => {
    if (!Array.isArray(testData?.questions) || testData.questions.length === 0) {
      setShuffledQuestions([]);
      setAnswers({});
      setCurrentQuestionIndex(0);
      setResultData(null);
      setShowModal(false);
      setIsSubmitting(false);
      setSessionStartedAtMs(null);
      setRemainingSeconds(null);
      didAutoSubmitRef.current = false;
      return;
    }

    setShuffledQuestions(createShuffledQuestions(testData.questions));
    setAnswers({});
    setCurrentQuestionIndex(0);
    setResultData(null);
    setShowModal(false);
    setIsSubmitting(false);
    setSessionStartedAtMs(resolveStartedAtMs(testData));
    setRemainingSeconds(null);
    didAutoSubmitRef.current = false;
  }, [testData]);

  useEffect(() => {
    if (!timeLimitMinutes || !sessionStartedAtMs || showModal) {
      setRemainingSeconds(null);
      return undefined;
    }

    const endTimeMs = resolveEndTimeMs(testData, sessionStartedAtMs, timeLimitMinutes);
    if (!Number.isFinite(endTimeMs)) {
      setRemainingSeconds(null);
      return undefined;
    }

    const updateRemainingTime = () => {
      const diff = Math.floor((endTimeMs - Date.now()) / 1000);
      setRemainingSeconds(Math.max(diff, 0));
    };

    updateRemainingTime();
    const intervalId = window.setInterval(updateRemainingTime, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [sessionStartedAtMs, showModal, testData, timeLimitMinutes]);

  const handleSelectAnswer = (questionId, answerValue) => {
    if (isSubmitting) return;

    setAnswers((previousAnswers) => ({
      ...previousAnswers,
      [questionId]: String(answerValue),
    }));
  };

  const handleSubmit = useCallback(
    async (autoSubmit = false) => {
      const firstUnansweredIndex = shuffledQuestions.findIndex((question) => {
        const answerValue = String(answers[question.id] ?? "");
        return !VALID_ANSWER_VALUES.includes(answerValue);
      });

      if (!autoSubmit && firstUnansweredIndex >= 0) {
        setCurrentQuestionIndex(firstUnansweredIndex);
        toast.error(
          `${unansweredCount} ta savol javobsiz qoldi. Yakunlashdan oldin ularni to'ldiring.`,
        );
        return;
      }

      const payloadAnswers = shuffledQuestions
        .map((question) => ({
          question_id: question.id,
          answer: String(answers[question.id] ?? ""),
        }))
        .filter((item) => Number.isInteger(item.question_id) && VALID_ANSWER_VALUES.includes(item.answer));

      if (payloadAnswers.length === 0) {
        toast.error("Kamida bitta javob belgilanishi kerak.");
        return;
      }

      try {
        setIsSubmitting(true);

        let rawResult;

        if (isCategoryMode) {
          const quizId = Number(testData?.quiz_id ?? testData?.id);

          if (!Number.isInteger(quizId)) {
            toast.error("Quiz ID topilmadi. Testni qaytadan boshlang.");
            return;
          }

          rawResult = await submitCategoryQuizMutation.mutateAsync({
            quizId,
            payload: { answers: payloadAnswers },
          });
        } else {
          const tokenData = localStorage.getItem("token");
          const token = tokenData ? JSON.parse(tokenData).access : null;
          const sectionId = testData?.section_id;

          if (!sectionId) {
            toast.error("Section ID topilmadi. Testni qaytadan oching.");
            return;
          }

          if (!token) {
            toast.error("Autorizatsiya ma'lumotlari topilmadi.");
            return;
          }

          const response = await axios.post(
            `${api}/api/section_one/${sectionId}/submit_quiz/`,
            { answers: payloadAnswers },
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
            },
          );

          rawResult = response.data;
        }

        setResultData(normalizeResultPayload(rawResult, shuffledQuestions.length));
        setShowModal(true);

        if (autoSubmit) {
          toast.error("Vaqt tugadi. Javoblar yuborildi.");
        } else {
          toast.success(isCategoryMode ? "Quiz yakunlandi." : "Test yakunlandi.");
        }
      } catch (error) {
        console.error("Test submit error:", error);
        toast.error(extractErrorMessage(error));
      } finally {
        setIsSubmitting(false);
      }
    },
    [answers, isCategoryMode, shuffledQuestions, submitCategoryQuizMutation, testData, unansweredCount],
  );

  useEffect(() => {
    if (remainingSeconds !== 0 || showModal || isSubmitting || didAutoSubmitRef.current) {
      return;
    }

    if (!shuffledQuestions.length) return;

    didAutoSubmitRef.current = true;
    void handleSubmit(true);
  }, [handleSubmit, isSubmitting, remainingSeconds, showModal, shuffledQuestions.length]);

  if (!Array.isArray(testData?.questions) || testData.questions.length === 0) {
    return <EmptyTestState onReturn={handleReturnToOrigin} buttonLabel={primaryLabel} />;
  }

  if (!shuffledQuestions.length) return <TestSkeleton />;
  if (!showModal && !security.ready) return <ExamSecurityGate security={security} />;

  return (
    <TestRunnerLayout
      answeredCount={answeredCount}
      answeredPercent={answeredPercent}
      contextLabel={contextLabel}
      courseTitle={courseTitle}
      currentQuestion={currentQuestion}
      currentQuestionIndex={currentQuestionIndex}
      handleReturnToOrigin={handleReturnToOrigin}
      handleSelectAnswer={handleSelectAnswer}
      handleSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      passPercent={passPercent}
      primaryLabel={primaryLabel}
      readingProgress={readingProgress}
      remainingSeconds={remainingSeconds}
      resultData={resultData}
      selectedAnswer={selectedAnswer}
      setCurrentQuestionIndex={setCurrentQuestionIndex}
      showModal={showModal}
      testTitle={testTitle}
      totalQuestions={totalQuestions}
      unansweredCount={unansweredCount}
    />
  );
}

export default Test;
