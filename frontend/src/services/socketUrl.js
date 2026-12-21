import { getApiBase } from "./apiBase.js";

const INTERNAL_BROWSER_UNSAFE_HOSTS = new Set([
  "iiv_web",
  "myedu",
  "0.0.0.0",
  "localhost",
  "127.0.0.1",
  "::1",
]);

const normalizeWebSocketScheme = (baseUrl) => {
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

    if (parsedUrl.protocol === "http:") parsedUrl.protocol = "ws:";
    if (parsedUrl.protocol === "https:") parsedUrl.protocol = "wss:";
    if (parsedUrl.protocol !== "ws:" && parsedUrl.protocol !== "wss:") {
      parsedUrl.protocol = "wss:";
    }

    parsedUrl.search = "";
    parsedUrl.hash = "";

    if (/\/api\/?$/i.test(parsedUrl.pathname)) {
      parsedUrl.pathname = parsedUrl.pathname.replace(/\/api\/?$/i, "/");
    }

    return parsedUrl.toString().replace(/\/+$/, "");
  } catch {
    const trimmedBaseUrl = String(baseUrl).trim().replace(/\/+$/, "");

    if (trimmedBaseUrl.startsWith("ws://") || trimmedBaseUrl.startsWith("wss://")) {
      return trimmedBaseUrl;
    }

    if (trimmedBaseUrl.startsWith("http://")) {
      return trimmedBaseUrl.replace(/^http:\/\//i, "ws://");
    }

    if (trimmedBaseUrl.startsWith("https://")) {
      return trimmedBaseUrl.replace(/^https:\/\//i, "wss://");
    }

    return `wss://${trimmedBaseUrl.replace(/^\/+/, "")}`;
  }
};

export const getWebSocketBaseUrl = () => {
  const explicitBase = import.meta.env.VITE_WS_URL?.replace(/\/+$/, "");
  if (explicitBase) return normalizeWebSocketScheme(explicitBase);

  const apiBase = getApiBase();
  if (!apiBase) {
    throw new Error("WebSocket manzili uchun VITE_WS_URL yoki VITE_API_URL topilmadi.");
  }

  return normalizeWebSocketScheme(apiBase);
};

export const createSocketUrl = (pathWithQuery) =>
  new URL(pathWithQuery, `${getWebSocketBaseUrl()}/`).toString();
