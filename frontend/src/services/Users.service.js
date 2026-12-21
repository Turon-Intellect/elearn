import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
import { getStoredTokens } from "./tokenStorage.js";

export const getStoredAccessToken = () => {
  return getStoredTokens()?.access ?? null;
};

class UsersService {
  async getCurrentUser(accessToken) {
    return this.getMe(accessToken);
  }

  async getMe(accessToken) {
    const apiBase = ensureApiBase();

    if (!accessToken) {
      throw new Error("Token topilmadi.");
    }

    return axios.get(`${apiBase}/api/user_one/me/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async updateMe(payload, accessToken) {
    const apiBase = ensureApiBase();

    if (!accessToken) {
      throw new Error("Token topilmadi.");
    }

    return axios.patch(`${apiBase}/api/user_one/me/`, payload, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });
  }

  async getStudents(filters = {}, signal) {
    const apiBase = ensureApiBase();

    const params = new URLSearchParams();

    if (filters.search) params.set("search", filters.search);
    if (filters.group) params.set("group", filters.group);
    if (filters.kurs) params.set("kurs", filters.kurs);

    return axios.get(`${apiBase}/api/students/?${params.toString()}`, {
      signal,
    });
  }
}

export default new UsersService();
