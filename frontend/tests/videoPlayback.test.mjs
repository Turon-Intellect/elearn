import test from "node:test";
import assert from "node:assert/strict";
import { resolveVideoSource, selectInitialLesson, playbackErrorMessage } from "../src/utils/videoPlayback.js";

test("video uses the same loopback hostname as its authenticated API session", () => {
  assert.equal(resolveVideoSource("http://localhost:8000/media/videos/lesson.mp4", "http://127.0.0.1:8000"), "http://127.0.0.1:8000/media/videos/lesson.mp4");
  assert.equal(resolveVideoSource("http://127.0.0.1:8000/media/videos/lesson.mp4", "http://localhost:8000"), "http://localhost:8000/media/videos/lesson.mp4");
});
test("relative media keeps encoded filenames and query parameters", () => {
  assert.equal(resolveVideoSource("/media/videos/lesson%20one.mp4?v=1", "https://learn.example.org"), "https://learn.example.org/media/videos/lesson%20one.mp4?v=1");
});
test("different ports and external media hosts remain distinct", () => {
  assert.equal(resolveVideoSource("http://localhost:8080/media/demo.mp4", "http://127.0.0.1:8000"), "http://localhost:8080/media/demo.mp4");
  assert.equal(resolveVideoSource("https://media.example.org/demo.mp4", "https://learn.example.org"), "https://media.example.org/demo.mp4");
  assert.equal(resolveVideoSource(null, "https://learn.example.org"), "");
});
const sections = [
  { id: 1, videos: [{ id: 1, video_file: null, is_accessible: true }, { id: 2, video_file: null, is_accessible: false }] },
  { id: 2, videos: [{ id: 3, video_file: "lesson.mp4", is_accessible: true }, { id: 4, video_file: "next.mp4", is_accessible: true }] },
];
test("initial selection skips missing local files when a playable lesson exists", () => {
  const selected = selectInitialLesson(sections);
  assert.equal(selected.video.id, 3);
  assert.equal(selected.section.id, 2);
});
test("library links select the exact requested video", () => {
  assert.equal(selectInitialLesson(sections, "4").video.id, 4);
  assert.equal(selectInitialLesson(sections, "999").video.id, 3);
});
test("empty courses and courses without local files do not crash", () => {
  assert.equal(selectInitialLesson([]), null);
  assert.equal(selectInitialLesson(undefined), null);
  assert.equal(selectInitialLesson([sections[0]]).video.id, 1);
});
test("network or codec failures do not claim that an uploaded file is absent", () => {
  assert.match(playbackErrorMessage(2), /ulanish/);
  assert.match(playbackErrorMessage(4), /format/);
  assert.doesNotMatch(playbackErrorMessage(2), /mavjud emas/);
});
