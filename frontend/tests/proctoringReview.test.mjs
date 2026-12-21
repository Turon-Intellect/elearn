import test from "node:test";
import assert from "node:assert/strict";
import { apiErrorText } from "../src/utils/apiErrors.js";
import { confidenceLabel, proctorTime, proctorLimitations, decisionOptions } from "../src/utils/proctoringUi.js";

test("HTML API failure is a short actionable message, never indexed source", () => {
  const text = apiErrorText({ response: { status: 500, data: "<!DOCTYPE html><html><body>traceback".repeat(2000) } });
  assert.ok(text.length < 150);
  assert.match(text, /Serverda xatolik/);
  assert.doesNotMatch(text, /0:|DOCTYPE|traceback/);
});
test("structured API errors remain useful and bounded", () => {
  assert.match(apiErrorText({ response: { status: 400, data: { review_note: ["Izoh kerak"] } } }), /review_note: Izoh kerak/);
  assert.ok(apiErrorText({ response: { data: { detail: "x".repeat(5000) } } }).length <= 700);
  assert.match(apiErrorText({ response: { status: 401 } }), /Qayta kiring/);
  assert.match(apiErrorText({ response: { status: 403 } }), /ruxsat yo‘q/);
  assert.equal(apiErrorText(new Error("Kamera ruxsati kerak")), "Kamera ruxsati kerak");
});
test("no confidence is invented for absent faces or invalid values", () => {
  for (const value of [null, undefined, NaN, Infinity, -1, 1.01, "0.95"]) assert.equal(confidenceLabel(value), "Qiymat berilmagan");
  assert.equal(confidenceLabel(0.953), "95.3%");
  assert.equal(confidenceLabel(0), "0.0%");
});
test("protected image failures in a Blob keep an actionable status message", () => {
  assert.match(apiErrorText({ response: { status: 403, data: new Blob(["Forbidden"]) } }), /ruxsat yo‘q/);
  assert.match(apiErrorText({ response: { status: 500, data: {} } }), /Serverda xatolik/);
  assert.match(apiErrorText({ response: { status: 401, data: "" } }), /Qayta kiring/);
});
test("server times are explicitly localized to Tashkent", () => {
  assert.equal(proctorTime(null), "—");
  assert.equal(proctorTime("invalid"), "—");
  assert.match(proctorTime("2026-12-19T10:00:00Z"), /15:00:00/);
});
test("review choices and browser limitations are explicit", () => {
  assert.deepEqual(decisionOptions.map(([key]) => key), ["confirmed", "not_confirmed", "needs_attention"]);
  assert.match(proctorLimitations, /ikkinchi monitor/);
  assert.match(proctorLimitations, /mustaqil tasdiqlangan qoidabuzarlik emas/);
});
