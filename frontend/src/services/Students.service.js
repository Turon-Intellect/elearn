import axios from "axios";
import { ensureApiBase } from "./apiBase.js";

// Login lookup must work independently of an old browser session.
const publicClient = axios.create();

const getStudentsFromPayload = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
};

const normalizeServiceError = (error, fallbackMessage) => {
  const payload = error?.response?.data;
  const detail =
    payload?.detail ||
    payload?.message ||
    payload?.error ||
    (typeof payload === "string" && payload.trim()) ||
    error?.message ||
    fallbackMessage;

  return {
    status: error?.response?.status ?? null,
    detail,
    message: detail,
    failedAttempts: payload?.failed_attempts ?? null,
    blockHours: payload?.block_hours ?? null,
    blockedUntil: payload?.blocked_until ?? null,
    remainingSeconds: payload?.remaining_seconds ?? null,
    verified: payload?.verified ?? null,
    raw: payload,
  };
};

export const normalizeStudentApiError = normalizeServiceError;

export const resolveStudentVerifyId = (student) => {
  const rawId = student?.student_id ?? student?.id ?? null;

  if (rawId === null || rawId === undefined || rawId === "") {
    return "";
  }

  return String(rawId).trim();
};

class StudentsService {
  async fetchStudents(filters = {}, signal) {
    try {
      const apiBase = ensureApiBase();
      const params = new URLSearchParams();

      if (filters.search) params.set("search", filters.search);
      if (filters.group) params.set("group", filters.group);
      if (filters.kurs) params.set("kurs", filters.kurs);

      const query = params.toString();
      const url = query ? `${apiBase}/api/students/public/?${query}` : `${apiBase}/api/students/public/`;
      const response = await publicClient.get(url, { signal });

      return getStudentsFromPayload(response.data);
    } catch (error) {
      throw normalizeServiceError(
        error,
        "Talabalar ro'yxatini olib bo'lmadi."
      );
    }
  }

  async verifyStudentBirthDay({ student, studentId, dateOfBirth }) {
    const apiBase = ensureApiBase();
    const resolvedStudentId =
      studentId && String(studentId).trim()
        ? String(studentId).trim()
        : resolveStudentVerifyId(student);

    if (!resolvedStudentId) {
      throw {
        status: null,
        detail: "Talabani tasdiqlash uchun student ID topilmadi.",
        message: "Talabani tasdiqlash uchun student ID topilmadi.",
      };
    }

    try {
      const response = await publicClient.post(`${apiBase}/api/students/public/verify/`, {
        student_id: resolvedStudentId,
        date_of_birth: dateOfBirth,
      });

      return response.data;
    } catch (error) {
      throw normalizeServiceError(
        error,
        "Tug'ilgan kunni tekshirishda xatolik yuz berdi."
      );
    }
  }

  async changeStudentPassword({
    student,
    studentId,
    dateOfBirth,
    newPassword,
    confirmPassword,
  }) {
    const apiBase = ensureApiBase();
    const resolvedStudentId =
      studentId && String(studentId).trim()
        ? String(studentId).trim()
        : resolveStudentVerifyId(student);

    if (!resolvedStudentId) {
      throw {
        status: null,
        detail: "Parolni yangilash uchun student ID topilmadi.",
        message: "Parolni yangilash uchun student ID topilmadi.",
      };
    }

    try {
      const response = await axios.post(`${apiBase}/api/students/change-password/`, {
        student_id: resolvedStudentId,
        date_of_birth: dateOfBirth,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      return response.data;
    } catch (error) {
      throw normalizeServiceError(
        error,
        "Parolni yangilashda xatolik yuz berdi."
      );
    }
  }
}

const studentsService = new StudentsService();

export const fetchStudents = (...args) => studentsService.fetchStudents(...args);
export const verifyStudentBirthDay = (...args) =>
  studentsService.verifyStudentBirthDay(...args);
export const changeStudentPassword = (...args) =>
  studentsService.changeStudentPassword(...args);

export default studentsService;
