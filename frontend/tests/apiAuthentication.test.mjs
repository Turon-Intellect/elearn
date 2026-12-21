import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import axios from "axios";
import { installApiAuthentication } from "../src/services/apiAuthentication.js";
import { getStoredTokens, saveStoredTokens } from "../src/services/tokenStorage.js";

const now = Date.now();
const jwt = (expiresIn, label = "token") => [
  Buffer.from('{"alg":"HS256"}').toString("base64url"),
  Buffer.from(JSON.stringify({ exp: Math.floor(now / 1000) + expiresIn, label })).toString("base64url"),
  "signature",
].join(".");

const oldAccess = jwt(600, "old");
const newAccess = jwt(3600, "new");
const expiredAccess = jwt(-60);
const authorization = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

const memoryStorage = () => {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  };
};

const response = (config, data = {}, status = 200) => ({ config, data, status, statusText: "", headers: {} });
const unauthorized = (config) => new axios.AxiosError(
  "Unauthorized", "ERR_BAD_REQUEST", config, undefined,
  response(config, { detail: "Given token not valid for any token type" }, 401),
);

function setup({ tokens = { access: oldAccess, refresh: "refresh-1" }, adapter, refreshAdapter } = {}) {
  const storage = memoryStorage();
  const session = memoryStorage();
  if (tokens) saveStoredTokens(tokens, storage, session);
  storage.setItem("theme", "dark");
  storage.setItem("video_progress_4_5", "retained");
  const client = axios.create({
    baseURL: "http://localhost:8000",
    adapter: async (config) => adapter ? adapter(config) : response(config),
  });
  const refreshClient = axios.create({
    adapter: async (config) => refreshAdapter ? refreshAdapter(config) : response(config, { access: newAccess }),
  });
  let redirects = 0;
  const auth = installApiAuthentication(client, {
    getApiBase: () => "http://127.0.0.1:8000", storage, session, refreshClient,
    onSessionExpired: () => { redirects += 1; }, now: () => now,
  });
  return { client, storage, session, auth, redirects: () => redirects };
}

test("parallel requests refresh an expired access token once, even with an old session marker", async () => {
  let refreshes = 0;
  const sent = [];
  const context = setup({
    tokens: { access: expiredAccess, refresh: "refresh-1" },
    adapter: (config) => { sent.push(config.headers.get("Authorization")); return response(config); },
    refreshAdapter: async (config) => {
      refreshes += 1;
      await setImmediate();
      return response(config, { access: newAccess, refresh: "rotated-refresh" });
    },
  });
  await Promise.all([
    context.client.get("/api/category-quizzes/", authorization(expiredAccess)),
    context.client.get("/api/live-quiz/live-quizzes/stats/", authorization(expiredAccess)),
    context.client.get("/api/user_one/me/", authorization(expiredAccess)),
  ]);
  assert.equal(refreshes, 1);
  assert.deepEqual(sent, Array(3).fill(`Bearer ${newAccess}`));
  assert.equal(getStoredTokens(context.storage).refresh, "rotated-refresh");
  assert.equal(getStoredTokens(context.session).access, newAccess);
  assert.equal(context.redirects(), 0);
});

test("parallel 401 responses share a refresh and retry with the new token", async () => {
  let refreshes = 0;
  const context = setup({
    adapter: (config) => {
      if (config.headers.get("Authorization") === `Bearer ${oldAccess}`) throw unauthorized(config);
      return response(config, { ok: true });
    },
    refreshAdapter: async (config) => {
      refreshes += 1;
      await setImmediate();
      return response(config, { access: newAccess });
    },
  });
  const results = await Promise.all([
    context.client.get("/api/category-quizzes/", authorization(oldAccess)),
    context.client.get("/api/live-quiz/live-quizzes/stats/", authorization(oldAccess)),
  ]);
  assert.equal(refreshes, 1);
  assert.ok(results.every(result => result.data.ok));
});

test("invalid refresh tokens clear auth and redirect once while preserving local preferences", async () => {
  const context = setup({
    tokens: { access: expiredAccess, refresh: "invalid-refresh" },
    refreshAdapter: async (config) => { await setImmediate(); throw unauthorized(config); },
  });
  await Promise.allSettled([
    context.client.get("/api/category-quizzes/", authorization(expiredAccess)),
    context.client.get("/api/live-quiz/live-quizzes/stats/", authorization(expiredAccess)),
  ]);
  assert.equal(context.redirects(), 1);
  assert.equal(context.storage.getItem("token"), null);
  assert.equal(context.session.getItem("token"), null);
  assert.equal(context.storage.getItem("theme"), "dark");
  assert.equal(context.storage.getItem("video_progress_4_5"), "retained");
});

test("refresh network failures retain the session and can be retried", async () => {
  let offline = true;
  const context = setup({
    tokens: { access: expiredAccess, refresh: "refresh-1" },
    refreshAdapter: (config) => {
      if (offline) throw new axios.AxiosError("Network Error", "ERR_NETWORK", config);
      return response(config, { access: newAccess });
    },
  });
  await assert.rejects(context.client.get("/api/category-quizzes/", authorization(expiredAccess)));
  assert.equal(getStoredTokens(context.storage).refresh, "refresh-1");
  assert.equal(context.redirects(), 0);
  offline = false;
  assert.equal((await context.client.get("/api/category-quizzes/", authorization(expiredAccess))).status, 200);
});

test("failed logins and requests to other servers do not refresh or erase a session", async () => {
  let refreshes = 0;
  const context = setup({
    adapter: (config) => { throw unauthorized(config); },
    refreshAdapter: (config) => { refreshes += 1; return response(config, { access: newAccess }); },
  });
  await assert.rejects(context.client.post("/api/token/", { password: "incorrect" }));
  await assert.rejects(context.client.get("https://example.com/api/private/", authorization(oldAccess)));
  assert.equal(refreshes, 0);
  assert.equal(context.redirects(), 0);
  assert.equal(getStoredTokens(context.storage).access, oldAccess);
});

test("a rejected refreshed token stops after one retry", async () => {
  let requests = 0;
  let refreshes = 0;
  const context = setup({
    adapter: (config) => { requests += 1; throw unauthorized(config); },
    refreshAdapter: (config) => { refreshes += 1; return response(config, { access: newAccess }); },
  });
  await assert.rejects(context.client.get("/api/category-quizzes/", authorization(oldAccess)));
  assert.equal(requests, 2);
  assert.equal(refreshes, 1);
  assert.equal(context.redirects(), 1);
});

test("refresh in flight cannot restore a logged out session", async () => {
  let completeRefresh;
  const context = setup({ refreshAdapter: (config) => new Promise(resolve => {
    completeRefresh = () => resolve(response(config, { access: newAccess }));
  }) });
  const pending = context.auth.refreshAccessToken();
  await setImmediate();
  context.storage.removeItem("token");
  completeRefresh();
  await assert.rejects(pending);
  assert.equal(context.storage.getItem("token"), null);
});

test("stale component headers are replaced with the current token", async () => {
  const context = setup({
    tokens: { access: newAccess, refresh: "refresh-1" },
    adapter: (config) => response(config, { authorization: config.headers.get("Authorization") }),
  });
  const result = await context.client.get("/api/user_one/me/", authorization(oldAccess));
  assert.equal(result.data.authorization, `Bearer ${newAccess}`);
});
