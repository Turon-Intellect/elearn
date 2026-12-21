// @ts-check

import axios from "axios";
import { getLiveQuizAccessToken } from "../utils/liveQuizAuth.js";

const INTERNAL_BROWSER_UNSAFE_HOSTS = new Set(["iiv_web", "0.0.0.0"]);

const normalizeBrowserSafeApiBase = (baseUrl) => {
  if (!baseUrl) return "";

  try {
    const parsedUrl = new URL(
      baseUrl,
      typeof window !== "undefined" ? window.location.origin : undefined,
    );

    if (
      typeof window !== "undefined" &&
      window.location.hostname &&
      INTERNAL_BROWSER_UNSAFE_HOSTS.has(parsedUrl.hostname.toLowerCase())
    ) {
      parsedUrl.hostname = window.location.hostname;
    }

    return parsedUrl.toString().replace(/\/+$/, "");
  } catch {
    return String(baseUrl).replace(/\/+$/, "");
  }
};

const getApiBase = () => normalizeBrowserSafeApiBase(import.meta.env.VITE_API_URL);

const ensureApiBase = () => {
  const apiBase = getApiBase();

  if (!apiBase) {
    throw new Error("VITE_API_URL topilmadi.");
  }

  return apiBase;
};

const getAuthHeaders = (headers = {}) => {
  const token = getLiveQuizAccessToken();

  return {
    ...headers,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const getRequestErrorMessage = (error, fallbackMessage) => {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.response?.data?.error ||
      fallbackMessage
    );
  }

  return fallbackMessage;
};

const request = async ({ headers, ...config }) => {
  const baseURL = ensureApiBase();

  return axios({
    baseURL,
    ...config,
    headers: getAuthHeaders(headers),
  });
};

const mutateDetail = async (url, data, fallbackMessage) => {
  try {
    return await request({
      url,
      method: "PATCH",
      data,
      headers:
        typeof FormData !== "undefined" && data instanceof FormData
          ? {}
          : { "Content-Type": "application/json" },
    });
  } catch (error) {
    if (!axios.isAxiosError(error) || error.response?.status !== 405) {
      throw new Error(getRequestErrorMessage(error, fallbackMessage));
    }
  }

  try {
    return await request({
      url,
      method: "PUT",
      data,
      headers:
        typeof FormData !== "undefined" && data instanceof FormData
          ? {}
          : { "Content-Type": "application/json" },
    });
  } catch (error) {
    throw new Error(getRequestErrorMessage(error, fallbackMessage));
  }
};

export const buildLiveQuizQuestionPayload = (question, quizId) => {
  const choices = question.choices.map((choice, index) => ({
    text: String(choice.text ?? "").trim(),
    order: index + 1,
    is_correct: Boolean(choice.isCorrect),
  }));

  const imageFile =
    typeof File !== "undefined" && question.imageFile instanceof File
      ? question.imageFile
      : null;
  const shouldUseMultipart = Boolean(imageFile) || Boolean(question.removeImage);

  if (!shouldUseMultipart) {
    return {
      live_quiz: quizId,
      text: String(question.text ?? "").trim(),
      time_limit_seconds: Number(question.timeLimitSeconds ?? 20),
      choices,
    };
  }

  const formData = new FormData();
  formData.append("live_quiz", String(quizId));
  formData.append("text", String(question.text ?? "").trim());
  formData.append(
    "time_limit_seconds",
    String(Number(question.timeLimitSeconds ?? 20)),
  );
  formData.append("choices", JSON.stringify(choices));

  if (imageFile) {
    formData.append("image", imageFile);
  } else if (question.removeImage) {
    formData.append("image", "");
  }

  return formData;
};

class LiveQuizApi {
  async getSubjects() {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/subjects/",
        method: "GET",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Fanlar ro'yxatini olishda xatolik."),
      );
    }
  }

  async getStats() {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/stats/",
        method: "GET",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Live quiz statistikasi olinmadi."),
      );
    }
  }

  async getLiveQuizzes() {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/",
        method: "GET",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Live quiz shablonlari olinmadi."),
      );
    }
  }

  async getLiveQuiz(quizId) {
    try {
      return await request({
        url: `/api/live-quiz/live-quizzes/${quizId}/`,
        method: "GET",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Live quiz detali olinmadi."),
      );
    }
  }

  async createLiveQuiz(payload) {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/",
        method: "POST",
        data: payload,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Live quiz yaratishda xatolik."),
      );
    }
  }

  async updateLiveQuiz(quizId, payload) {
    return mutateDetail(
      `/api/live-quiz/live-quizzes/${quizId}/`,
      payload,
      "Live quizni yangilashda xatolik.",
    );
  }

  async createQuestion(payload) {
    try {
      return await request({
        url: "/api/live-quiz/live-quiz-questions/",
        method: "POST",
        data: payload,
        headers:
          typeof FormData !== "undefined" && payload instanceof FormData
            ? {}
            : { "Content-Type": "application/json" },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Savolni saqlashda xatolik."),
      );
    }
  }

  async updateQuestion(questionId, payload) {
    return mutateDetail(
      `/api/live-quiz/live-quiz-questions/${questionId}/`,
      payload,
      "Savolni yangilashda xatolik.",
    );
  }

  async deleteQuestion(questionId) {
    try {
      return await request({
        url: `/api/live-quiz/live-quiz-questions/${questionId}/`,
        method: "DELETE",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Savolni o'chirishda xatolik."),
      );
    }
  }

  async prepareLiveQuiz(quizId) {
    try {
      return await request({
        url: `/api/live-quiz/live-quizzes/${quizId}/prepare/`,
        method: "POST",
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Sessiyani tayyorlashda xatolik."),
      );
    }
  }

  async findGame(code) {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/find-game/",
        method: "GET",
        params: { code },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Bu kod bo'yicha game topilmadi."),
      );
    }
  }

  async joinLiveQuiz(payload) {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/join/",
        method: "POST",
        data: payload,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      if (error.response?.data?.requires_face_verification) throw error;
      throw new Error(
        getRequestErrorMessage(error, "Lobbyga qo'shilishda xatolik."),
      );
    }
  }

  async startLiveQuiz(quizId, payload) {
    try {
      return await request({
        url: `/api/live-quiz/live-quizzes/${quizId}/start/`,
        method: "POST",
        data: payload,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Sessiyani boshlashda xatolik."),
      );
    }
  }

  async submitAnswer(payload) {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/answer/",
        method: "POST",
        data: payload,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Javob yuborishda xatolik."),
      );
    }
  }

  async advanceLiveQuiz(quizId, payload) {
    try {
      return await request({
        url: `/api/live-quiz/live-quizzes/${quizId}/advance/`,
        method: "POST",
        data: payload,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Keyingi bosqichga o'tishda xatolik."),
      );
    }
  }

  async getSessionState(code) {
    try {
      return await request({
        url: "/api/live-quiz/live-quizzes/session-state/",
        method: "GET",
        params: { code },
      });
    } catch (error) {
      throw new Error(
        getRequestErrorMessage(error, "Session holati olinmadi."),
      );
    }
  }
}

export default new LiveQuizApi();
