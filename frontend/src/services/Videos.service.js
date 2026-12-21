import axios from "axios";
import { getStoredAccessToken } from "./Users.service.js";
import { ensureApiBase } from "./apiBase.js";

class Videos {
  async getVideos(param) {
    const accessToken = getStoredAccessToken();
    if (!accessToken) throw new Error("Token topilmadi.");
    return axios.get(
        `${ensureApiBase()}/api/section_one/?course=${param}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );
  }

  async getComents(param) {
    const accessToken = getStoredAccessToken();

    try {
      if (!accessToken) {
        throw new Error("Token topilmadi.");
      }

      return axios.get(
        `${ensureApiBase()}/api/comments/?video=${param.id}&page=${param.page}&page_size=20`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );
    } catch (err) {
      return { data: err.message };
    }
  }
}

export default new Videos();
