// Read temporary Django-issued tokens from stdin; never write or print them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import axios from "axios";
import { installApiAuthentication } from "../src/services/apiAuthentication.js";
import { getStoredTokens, saveStoredTokens } from "../src/services/tokenStorage.js";

const fixture = JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, ""));
const baseURL = "http://127.0.0.1:8000";
const storage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
};
const local = storage();
const session = storage();
saveStoredTokens(fixture, local, session);
const headers = { Authorization: `Bearer ${fixture.access}` };
const client = axios.create({ baseURL, proxy: false, timeout: 15000 });
const paths = ["/api/category-quizzes/", "/api/live-quiz/live-quizzes/stats/"];
for (const path of paths) {
  const rejected = await client.get(path, { headers, validateStatus: () => true });
  assert.equal(rejected.status, 401, "Fixture should reproduce the expired-token failure");
}
const refreshClient = axios.create({ proxy: false, timeout: 15000 });
let refreshes = 0;
refreshClient.interceptors.request.use((config) => { refreshes += 1; return config; });
const authentication = installApiAuthentication(client, {
  getApiBase: () => baseURL, storage: local, session, refreshClient,
  onSessionExpired: () => { throw new Error("Session should have been recovered"); },
});
const results = await Promise.all(paths.map(path => client.get(path, { headers })));
assert.equal(refreshes, 1);
assert.notEqual(getStoredTokens(local).access, fixture.access);
assert.equal(getStoredTokens(local).access, getStoredTokens(session).access);
for (let index = 0; index < paths.length; index += 1) {
  assert.equal(results[index].status, 200);
  console.log(`${paths[index]}: expired access 401 -> automatic refresh -> 200`);
}
authentication.dispose();
console.log("Both local APIs recovered with one refresh; tokens synchronized.");
