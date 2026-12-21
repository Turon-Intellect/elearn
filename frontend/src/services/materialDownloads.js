import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
import { getStoredAccessToken } from "./Users.service.js";

export async function downloadMaterialFile(item) {
  const target = `${ensureApiBase()}/api/material-files/${encodeURIComponent(String(item.id))}/`;
  // HEAD refreshes JWT/cookie access without loading a potentially 2 GB body
  // into JavaScript memory. The browser then streams the attachment to disk.
  await axios.head(target, { headers: { Authorization: `Bearer ${getStoredAccessToken()}` }, withCredentials: true });
  const link = document.createElement("a");
  link.href = target;
  link.download = item.file_name || item.title || "material";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
