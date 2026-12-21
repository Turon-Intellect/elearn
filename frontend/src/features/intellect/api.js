import axios from "axios";
import { ensureApiBase } from "../../services/apiBase.js";
import { getStoredAccessToken } from "../../services/Users.service.js";
import { downloadMaterialFile } from "../../services/materialDownloads.js";
import { apiErrorText } from "../../utils/apiErrors.js";

export const rows = data => Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];
export async function intellect(path, method = "get", data, options = {}) {
  const response = await axios({ ...options, url: `${ensureApiBase()}/api/intellect/${path}`, method, data,
    headers: getStoredAccessToken() ? { Authorization: `Bearer ${getStoredAccessToken()}` } : {} });
  if (response.status === 204) return null;
  if (typeof response.data === "string") throw new Error("Serverdan kutilgan JSON ma’lumoti kelmadi. Sahifani yangilang yoki administratorga xabar bering.");
  return response.data;
}
export function errorText(error) {
  return apiErrorText(error);
}
export async function downloadMaterial(item) {
  return downloadMaterialFile(item);
}
