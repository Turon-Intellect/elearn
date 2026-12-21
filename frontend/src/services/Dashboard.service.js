import axios from "axios";
import { ensureApiBase } from "./apiBase.js";

const DASHBOARD_ENDPOINTS = {
  admin: "/api/dashboard/admin-summary/",
  student: "/api/dashboard/student-summary/",
  teacher: "/api/dashboard/teacher-summary/",
};

const getAccessToken = () => {
  try {
    return JSON.parse(localStorage.getItem("token"))?.access ?? null;
  } catch {
    return null;
  }
};

class DashboardService {
  async getSummary(role) {
    const accessToken = getAccessToken();
    const normalizedRole = String(role ?? "").toLowerCase();
    const endpoint = DASHBOARD_ENDPOINTS[normalizedRole];

    if (!endpoint) {
      throw new Error(`Unsupported dashboard role: ${normalizedRole || "unknown"}`);
    }

    return axios.get(`${ensureApiBase()}${endpoint}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }
}

export default new DashboardService();
