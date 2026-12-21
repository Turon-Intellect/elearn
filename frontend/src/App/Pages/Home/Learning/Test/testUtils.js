const VALID_ANSWER_VALUES = ["1", "2", "3", "4"];

export { VALID_ANSWER_VALUES };

const shuffleItems = (items = []) => [...items].sort(() => Math.random() - 0.5);

export const clampPercent = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, Math.round(numericValue)));
};

export const toPositiveNumber = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) return null;
  return numericValue;
};

export const formatSeconds = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const restSeconds = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${restSeconds}`;
};

export const extractErrorMessage = (error) => {
  const data = error?.response?.data;
  if (!data) return error?.message || "Noma'lum xatolik";

  if (typeof data.reason === "string" && data.reason.trim()) return data.reason;
  if (typeof data.detail === "string" && data.detail.trim()) return data.detail;

  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return String(data.non_field_errors[0]);
  }

  if (typeof data.message === "string" && data.message.trim()) return data.message;
  return error?.message || "Noma'lum xatolik";
};

const normalizeRunnerOptions = (question = {}) => {
  if (Array.isArray(question?.options) && question.options.length > 0) {
    return question.options
      .map((option, index) => ({
        answer_value: String(option?.value ?? option?.answer_value ?? index + 1),
        text: String(option?.text ?? option?.label ?? option?.title ?? ""),
      }))
      .filter(
        (option) =>
          VALID_ANSWER_VALUES.includes(option.answer_value) && option.text.trim().length > 0,
      );
  }

  return [
    { answer_value: "1", text: question?.option1 },
    { answer_value: "2", text: question?.option2 },
    { answer_value: "3", text: question?.option3 },
    { answer_value: "4", text: question?.option4 },
  ]
    .map((option) => ({
      ...option,
      text: String(option.text ?? ""),
    }))
    .filter(
      (option) =>
        VALID_ANSWER_VALUES.includes(option.answer_value) && option.text.trim().length > 0,
    );
};

export const createShuffledQuestions = (questions = []) =>
  shuffleItems(
    questions
      .map((question) => ({
        ...question,
        id: Number(question?.id),
        question: String(question?.question ?? ""),
        options: shuffleItems(normalizeRunnerOptions(question)),
      }))
      .filter((question) => Number.isInteger(question.id) && question.question.trim().length > 0),
  );

export const getOptionLabel = (index) => String.fromCharCode(65 + index);

export const resolveTimeLimitMinutes = (testData = {}) =>
  toPositiveNumber(
    testData?.time_limit_minutes ??
      testData?.time_limit ??
      testData?.quiz?.time_limit_minutes ??
      testData?.quiz?.time_limit,
  );

export const resolveStartedAtMs = (testData = {}) => {
  const startedAt = testData?.started_at;
  const parsed = Date.parse(startedAt ?? "");
  return Number.isFinite(parsed) ? parsed : Date.now();
};

export const resolveEndTimeMs = (testData, startedAtMs, timeLimitMinutes) => {
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(timeLimitMinutes)) return null;

  const sessionEndMs = startedAtMs + timeLimitMinutes * 60 * 1000;
  const availabilityEndMs = Date.parse(testData?.available_until ?? "");

  if (!Number.isFinite(availabilityEndMs)) return sessionEndMs;
  return Math.min(sessionEndMs, availabilityEndMs);
};

export const normalizeResultPayload = (rawResult, totalQuestions) => {
  const source = rawResult?.attempt ?? rawResult ?? {};
  const bestPercent = rawResult?.best_percent ?? source?.best_percent;
  const remainingAttempts =
    rawResult?.remaining_attempts ?? source?.remaining_attempts;
  const timeExceeded =
    rawResult?.time_exceeded ?? source?.time_exceeded ?? null;

  return {
    total_questions: Number(source?.total_questions) || totalQuestions,
    correct_answers: Number(source?.correct_answers) || 0,
    percent: clampPercent(source?.percent),
    is_passed: Boolean(source?.is_passed),
    best_percent: Number.isFinite(Number(bestPercent))
      ? clampPercent(bestPercent)
      : null,
    remaining_attempts: Number.isFinite(Number(remainingAttempts))
      ? Math.max(0, Number(remainingAttempts))
      : null,
    time_exceeded:
      timeExceeded === null || timeExceeded === undefined
        ? null
        : Boolean(timeExceeded),
  };
};
