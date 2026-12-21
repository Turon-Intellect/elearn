import assert from "node:assert/strict";
import test from "node:test";
import { installExamSecurityEvents } from "../src/utils/examSecurityEvents.js";

const event = (type, properties = {}) => Object.assign(new Event(type, { cancelable: true }), properties);

test("window, tab and fullscreen incidents are recorded and listeners are cleaned up", () => {
  const document = Object.assign(new EventTarget(), { hidden: false, fullscreenElement: {} });
  const window = new EventTarget();
  const incidents = [];
  const dispose = installExamSecurityEvents({ document, window, onIncident: reason => incidents.push(reason) });
  window.dispatchEvent(event("blur"));
  document.hidden = true;
  document.dispatchEvent(event("visibilitychange"));
  document.fullscreenElement = null;
  document.dispatchEvent(event("fullscreenchange"));
  assert.deepEqual(incidents, ["window_blur", "tab_hidden", "fullscreen_exit"]);
  dispose();
  document.dispatchEvent(event("keydown", { key: "p", ctrlKey: true }));
  assert.equal(incidents.length, 3);
});

test("print, copy and delivered screenshot shortcuts are blocked without touching the clipboard", () => {
  const document = new EventTarget();
  const window = new EventTarget();
  const incidents = [];
  const dispose = installExamSecurityEvents({ document, window, onIncident: reason => incidents.push(reason) });
  for (const properties of [{ key: "PrintScreen" }, { key: "p", ctrlKey: true }, { key: "c", ctrlKey: true }]) {
    const key = event("keydown", properties);
    document.dispatchEvent(key);
    assert.equal(key.defaultPrevented, true);
  }
  assert.deepEqual(incidents, ["screenshot_shortcut", "print_shortcut", "clipboard_shortcut"]);
  dispose();
});
