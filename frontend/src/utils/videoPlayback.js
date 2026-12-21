const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function resolveVideoSource(source, apiBase) {
  if (!source) return "";
  try {
    const api = new URL(apiBase);
    const video = new URL(source, api);
    // Old query data may contain the other loopback hostname. Keep the same
    // site as authenticated API requests so Strict media cookies are sent.
    if (loopback.has(api.hostname) && loopback.has(video.hostname) && api.port === video.port && api.protocol === video.protocol) {
      video.hostname = api.hostname;
    }
    return video.href;
  } catch { return source; }
}

export function selectInitialLesson(sections, requestedId) {
  const items = (Array.isArray(sections) ? sections : []).flatMap(section =>
    (Array.isArray(section.videos) ? section.videos : []).map(video => ({ section, video })));
  return items.find(({ video }) => String(video.id) === String(requestedId) && video.is_accessible !== false) ||
    items.find(({ video }) => Boolean(video.video_file) && video.is_accessible !== false) ||
    items.find(({ video }) => video.is_accessible !== false) || items[0] || null;
}

export function playbackErrorMessage(code) {
  if (code === 2) return "Videoni yuklashda ulanish uzildi yoki sessiya yangilanishi kerak. Qayta urinib ko‘ring.";
  if (code === 3 || code === 4) return "Brauzer bu video formatini ijro eta olmadi. Qayta urinib ko‘ring.";
  return "Video ijrosi to‘xtadi. Qayta urinib ko‘ring.";
}
