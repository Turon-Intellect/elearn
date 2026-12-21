// A join-to-player transition is used once. Browser history and page reloads
// cannot reuse it to skip the next FaceID check.
const entries = new Set();

export function markLiveQuizEntry(code) {
  entries.add(String(code));
}

export function hasLiveQuizEntry(code) {
  return entries.has(String(code));
}

export function consumeLiveQuizEntry(code) {
  entries.delete(String(code));
}
