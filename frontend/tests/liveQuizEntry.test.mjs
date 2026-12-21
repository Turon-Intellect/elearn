import assert from "node:assert/strict";
import test from "node:test";
import { markLiveQuizEntry, hasLiveQuizEntry, consumeLiveQuizEntry } from "../src/features/liveQuiz/utils/liveQuizEntry.js";

test("a FaceID-checked join authorizes only the immediate player transition", () => {
  markLiveQuizEntry("123456");
  assert.equal(hasLiveQuizEntry("123456"), true);
  assert.equal(hasLiveQuizEntry("654321"), false);
  consumeLiveQuizEntry("123456");
  assert.equal(hasLiveQuizEntry("123456"), false);
});

test("a browser reload cannot recover authorization from saved route state", async () => {
  markLiveQuizEntry("111111");
  const reloadedPage = await import("../src/features/liveQuiz/utils/liveQuizEntry.js?reload");
  assert.equal(reloadedPage.hasLiveQuizEntry("111111"), false);
  consumeLiveQuizEntry("111111");
});
