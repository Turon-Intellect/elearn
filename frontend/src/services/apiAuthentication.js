import axios from "axios";
import { clearStoredSession, getStoredTokens, saveStoredTokens } from "./tokenStorage.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const isExpiring = (token, now) => {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(base64));
    return typeof exp !== "number" || exp * 1000 <= now() + 30000;
  } catch {
    return true;
  }
};

export const installApiAuthentication = (client, {
  getApiBase,
  storage = globalThis.localStorage,
  session = globalThis.sessionStorage,
  refreshClient = axios.create({ timeout: 15000 }),
  onSessionExpired = () => {
    if (window.location.pathname !== "/login") window.location.replace("/login");
  },
  now = Date.now,
}) => {
  let pendingRefresh = null;
  let redirected = false;
  const readTokens = () => getStoredTokens(storage);

  const expireSession = () => {
    clearStoredSession(storage, session);
    if (!redirected) {
      redirected = true;
      onSessionExpired();
    }
    const error = new Error("Sessiya tugadi. Qayta kiring.");
    error.code = "AUTH_SESSION_EXPIRED";
    return error;
  };

  const refreshAccessToken = async () => {
    const original = readTokens();
    if (!original?.refresh) throw expireSession();
    if (pendingRefresh?.token === original.refresh) return pendingRefresh.promise;

    const promise = (async () => {
      try {
        const response = await refreshClient.post(`${getApiBase()}/refresh/`, { refresh: original.refresh });
        const current = readTokens();
        // Logging out or signing in elsewhere while refresh is in flight must
        // not resurrect the previous session or overwrite the new account.
        if (!current) throw expireSession();
        if (current.refresh !== original.refresh) return current.access;
        if (!response.data?.access || isExpiring(response.data.access, now)) throw expireSession();
        saveStoredTokens({ ...current, ...response.data }, storage, session);
        redirected = false;
        return response.data.access;
      } catch (error) {
        const current = readTokens();
        if (current?.access && current.access !== original.access && !isExpiring(current.access, now)) {
          return current.access;
        }
        if (current?.refresh === original.refresh && [400, 401, 403].includes(error.response?.status)) {
          throw expireSession();
        }
        // Network errors and server outages leave the stored session intact.
        throw error;
      }
    })();
    pendingRefresh = { token: original.refresh, promise };
    try {
      return await promise;
    } finally {
      if (pendingRefresh?.promise === promise) pendingRefresh = null;
    }
  };

  const isProtectedApiRequest = (config) => {
    const api = new URL(`${getApiBase()}/`);
    const url = new URL(config.url, config.baseURL || api);
    const sameOrigin = url.origin === api.origin || (
      LOOPBACK_HOSTS.has(api.hostname) && LOOPBACK_HOSTS.has(url.hostname) &&
      api.protocol === url.protocol && api.port === url.port
    );
    if (!sameOrigin || /\/(?:refresh|api\/token)\/$/.test(url.pathname)) return false;
    return /^Bearer\s/i.test(String(axios.AxiosHeaders.from(config.headers).get("Authorization") || ""));
  };

  const requestId = client.interceptors.request.use(async (config) => {
    if (!isProtectedApiRequest(config)) return config;
    const tokens = readTokens();
    if (!tokens?.access && !tokens?.refresh) throw expireSession();
    const access = isExpiring(tokens?.access, now) ? await refreshAccessToken() : tokens.access;
    config.headers = axios.AxiosHeaders.from(config.headers);
    config.headers.set("Authorization", `Bearer ${access}`);
    config._managedAuth = true;
    config._sentAccessToken = access;
    return config;
  });

  const responseId = client.interceptors.response.use((response) => response, async (error) => {
    const config = error.config;
    if (error.response?.status !== 401 || !config?._managedAuth) throw error;
    if (config._authRetried) {
      if (readTokens()?.access === config._sentAccessToken) throw expireSession();
      throw error;
    }
    config._authRetried = true;
    const current = readTokens();
    // A parallel request may already have refreshed while this 401 was in transit.
    const access = current?.access && current.access !== config._sentAccessToken && !isExpiring(current.access, now)
      ? current.access
      : await refreshAccessToken();
    config.headers.set("Authorization", `Bearer ${access}`);
    return client.request(config);
  });

  return {
    refreshAccessToken,
    dispose() {
      client.interceptors.request.eject(requestId);
      client.interceptors.response.eject(responseId);
    },
  };
};
