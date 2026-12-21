const INTERNAL_BROWSER_UNSAFE_HOSTS = new Set([
  "iiv_web",
  "myedu",
  "0.0.0.0",
  "localhost",
  "127.0.0.1",
  "::1",
]);

const stripEdgeQuotes = (value) => String(value ?? "").trim().replace(/^['"]+|['"]+$/g, "");

export const normalizeBrowserSafeApiBase = (baseUrl) => {
  const sanitizedBaseUrl = stripEdgeQuotes(baseUrl);

  if (!sanitizedBaseUrl) return "";

  try {
    const parsedUrl = new URL(
      sanitizedBaseUrl,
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
    return sanitizedBaseUrl.replace(/\/+$/, "");
  }
};

export const getApiBase = () => normalizeBrowserSafeApiBase(import.meta.env.VITE_API_URL);

export const ensureApiBase = () => {
  const apiBase = getApiBase();

  if (!apiBase) {
    throw new Error("VITE_API_URL topilmadi.");
  }

  return apiBase;
};
