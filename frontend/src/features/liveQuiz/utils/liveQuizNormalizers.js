// @ts-check

import {
  clamp,
  normalizeGameCodeInput,
  safeText,
  toNumber,
} from "./liveQuizFormatters.js";

export const safeArray = (value) => (Array.isArray(value) ? value : []);

const getTeacherName = (teacher, fallback = "") => {
  if (typeof teacher === "string") return teacher.trim() || fallback;

  const fullName = [teacher?.first_name, teacher?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  return fullName || fallback;
};

export const normalizeLiveQuizSubject = (rawSubject) => {
  return {
    id: toNumber(rawSubject?.id),
    title: safeText(rawSubject?.title || rawSubject?.subject_name, "Noma'lum fan"),
    subjectName: safeText(
      rawSubject?.subject_name || rawSubject?.title,
      "Noma'lum fan",
    ),
  };
};

export const normalizeLiveQuizChoice = (rawChoice, index = 0) => {
  return {
    id: rawChoice?.id ?? null,
    text: safeText(rawChoice?.text),
    order: toNumber(rawChoice?.order, index + 1),
    isCorrect: Boolean(rawChoice?.is_correct),
  };
};

export const normalizeLiveQuizQuestion = (rawQuestion, index = 0) => {
  const choices = safeArray(rawQuestion?.choices)
    .map((choice, choiceIndex) => normalizeLiveQuizChoice(choice, choiceIndex))
    .sort((left, right) => left.order - right.order);

  return {
    id: rawQuestion?.id ?? null,
    text: safeText(rawQuestion?.text),
    order: toNumber(rawQuestion?.order, index + 1),
    timeLimitSeconds: clamp(
      toNumber(rawQuestion?.time_limit_seconds, 20),
      5,
      180,
    ),
    imageUrl:
      rawQuestion?.image_url ||
      rawQuestion?.image ||
      rawQuestion?.question_image ||
      null,
    maxScore: toNumber(rawQuestion?.max_score, 1000),
    choices,
  };
};

export const normalizeLiveQuizTemplate = (rawQuiz) => {
  const questions = safeArray(rawQuiz?.questions)
    .map((question, index) => normalizeLiveQuizQuestion(question, index))
    .sort((left, right) => left.order - right.order);

  return {
    id: rawQuiz?.id ?? null,
    title: safeText(rawQuiz?.title, "Live quiz"),
    description: safeText(rawQuiz?.description),
    categoryId: toNumber(
      rawQuiz?.category_id ?? rawQuiz?.category?.id ?? rawQuiz?.category,
    ),
    subjectName: safeText(
      rawQuiz?.subject_name ||
        rawQuiz?.category?.title ||
        rawQuiz?.category_title,
      "Noma'lum fan",
    ),
    teacherId: rawQuiz?.teacher_id ?? rawQuiz?.teacher?.id ?? null,
    teacherName: safeText(
      rawQuiz?.teacher_name || getTeacherName(rawQuiz?.teacher),
      "O'qituvchi ko'rsatilmagan",
    ),
    isActive: rawQuiz?.is_active ?? true,
    questions,
    totalQuestions: toNumber(rawQuiz?.total_questions, questions.length),
    createdAt: rawQuiz?.created_at ?? null,
    updatedAt: rawQuiz?.updated_at ?? null,
  };
};

export const normalizeLiveQuizParticipant = (rawParticipant) => {
  return {
    userId: rawParticipant?.user_id ?? rawParticipant?.id ?? null,
    displayName: safeText(
      rawParticipant?.display_name || rawParticipant?.name,
      "Ishtirokchi",
    ),
    score: toNumber(rawParticipant?.score),
    joinedAt: rawParticipant?.joined_at ?? null,
  };
};

export const normalizeLiveQuizLeaderboard = (rawLeaderboard) => {
  return safeArray(rawLeaderboard)
    .map(normalizeLiveQuizParticipant)
    .sort((left, right) => right.score - left.score)
    .map((participant, index) => ({
      ...participant,
      rank: index + 1,
    }));
};

export const normalizeLiveQuizSession = (rawPayload) => {
  const payload = rawPayload?.session ?? rawPayload?.payload ?? rawPayload;
  const leaderboard = normalizeLiveQuizLeaderboard(payload?.leaderboard);
  const participants = safeArray(
    payload?.participants ?? payload?.joined_users ?? payload?.players,
  ).map(normalizeLiveQuizParticipant);

  return {
    code: normalizeGameCodeInput(payload?.code),
    quiz: payload?.quiz ? normalizeLiveQuizTemplate(payload.quiz) : null,
    status: safeText(payload?.status, "lobby").toLowerCase(),
    joinedCount: toNumber(payload?.joined_count, participants.length),
    currentQuestionIndex: toNumber(payload?.current_question_index),
    currentQuestionNumber: toNumber(payload?.current_question_number, 1),
    totalQuestions: toNumber(
      payload?.total_questions,
      payload?.quiz?.total_questions ?? payload?.quiz?.questions?.length ?? 0,
    ),
    currentQuestion: payload?.current_question
      ? normalizeLiveQuizQuestion(
          payload.current_question,
          payload?.current_question_index,
        )
      : null,
    leaderboard,
    participants,
    startedAt: payload?.started_at ?? null,
    finishedAt: payload?.finished_at ?? null,
    questionStartedAt:
      payload?.question_started_at ?? payload?.current_question_started_at ?? null,
    questionEndsAt:
      payload?.question_ends_at ?? payload?.current_question_ends_at ?? null,
    questionSummary: payload?.question_summary
      ? {
          questionId:
            payload.question_summary.question_id ??
            payload.question_summary.id ??
            null,
          answersReceived: toNumber(payload.question_summary.answers_received),
          correctAnswers: toNumber(payload.question_summary.correct_answers),
          unanswered: toNumber(payload.question_summary.unanswered),
        }
      : null,
    me: payload?.me ? normalizeLiveQuizParticipant(payload.me) : null,
    raw: payload,
  };
};

export const normalizeLiveQuizStats = (rawStats) => {
  const payload = rawStats?.payload ?? rawStats?.stats ?? rawStats;

  return {
    teachersCreatedCount: toNumber(payload?.teachers_created_count),
    totalQuizzesCreated: toNumber(payload?.total_quizzes_created),
    totalSessionsLaunched: toNumber(payload?.total_sessions_launched),
    totalParticipantJoins: toNumber(payload?.total_participant_joins),
    activeSessions: toNumber(payload?.active_sessions),
    categoryUsage: safeArray(payload?.category_usage)
      .map((item) => ({
        id: item?.id ?? item?.category_id ?? null,
        title: safeText(item?.title || item?.subject_name, "Noma'lum fan"),
        usageCount: toNumber(
          item?.usage_count ?? item?.count ?? item?.quizzes_count,
        ),
      }))
      .sort((left, right) => right.usageCount - left.usageCount),
  };
};

export const normalizeLiveQuizAnswerFeedback = (rawFeedback) => {
  if (!rawFeedback) return null;

  const payload = rawFeedback?.payload ?? rawFeedback?.result ?? rawFeedback;

  const hasCorrectFlag =
    typeof payload?.is_correct === "boolean" ||
    typeof payload?.correct === "boolean";

  return {
    isCorrect: hasCorrectFlag
      ? Boolean(payload?.is_correct ?? payload?.correct)
      : null,
    gainedScore: toNumber(
      payload?.gained_score ?? payload?.score_delta ?? payload?.added_score,
      0,
    ),
    currentScore: toNumber(
      payload?.current_score ?? payload?.score ?? payload?.total_score,
      0,
    ),
    leaderboardPosition: toNumber(
      payload?.leaderboard_position ?? payload?.position ?? payload?.rank,
      0,
    ),
    message: safeText(payload?.message),
    raw: payload,
  };
};
