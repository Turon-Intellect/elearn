// Browser events are evidence of window activity, not proof of cheating.
export const installExamSecurityEvents = ({ document, window, onIncident }) => {
  const lastEvent = new Map();
  const report = (reason, detail) => {
    const now = Date.now();
    if (now - (lastEvent.get(reason) || 0) < 1000) return;
    lastEvent.set(reason, now);
    onIncident(reason, detail);
  };
  const visibility = () => { if (document.hidden) report("tab_hidden", "Boshqa sahifa yoki oynaga o‘tildi."); };
  const blur = () => report("window_blur", "Test oynasi fokusni yo‘qotdi.");
  const fullscreen = () => { if (!document.fullscreenElement) report("fullscreen_exit", "To‘liq ekran rejimidan chiqildi."); };
  const keydown = (event) => {
    const key = String(event.key || "").toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    let reason;
    if (key === "printscreen" || (event.metaKey && event.shiftKey && key === "s")) reason = "screenshot_shortcut";
    else if (modifier && key === "p") reason = "print_shortcut";
    else if (modifier && ["c", "x", "v", "a"].includes(key)) reason = "clipboard_shortcut";
    else if (key === "f12" || (modifier && event.shiftKey && ["i", "j", "c"].includes(key))) reason = "developer_tools_shortcut";
    if (reason) { event.preventDefault(); report(reason, "Testda cheklangan klaviatura amali bajarildi."); }
  };
  const keyup = (event) => { if (event.key === "PrintScreen") keydown(event); };
  const blockCopy = (event) => { event.preventDefault(); report("copy_attempt", "Test matnini nusxalashga urinish."); };
  const contextmenu = (event) => { event.preventDefault(); report("context_menu", "Testda kontekst menyusi ochishga urinish."); };
  const listeners = [
    [document, "visibilitychange", visibility], [window, "blur", blur],
    [document, "fullscreenchange", fullscreen], [document, "keydown", keydown],
    [document, "keyup", keyup], [document, "copy", blockCopy], [document, "cut", blockCopy],
    [document, "contextmenu", contextmenu],
  ];
  listeners.forEach(([target, type, handler]) => target.addEventListener(type, handler));
  return () => listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
};
