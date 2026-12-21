import { useEffect } from "react";

export default function useVideoPlayerShortcuts({
  isCompleted,
  seekBy,
  toggleFullscreen,
  toggleMute,
  togglePlay,
}) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      const tagName = event.target?.tagName;
      const isTypingField =
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        event.target?.isContentEditable;

      if (isTypingField) return;
      if (event.code === "Space") return void (event.preventDefault(), togglePlay());
      if (event.code === "KeyF") return void (event.preventDefault(), toggleFullscreen());
      if (event.code === "KeyM") return void (event.preventDefault(), toggleMute());
      if (event.code === "ArrowLeft") return void (event.preventDefault(), seekBy(-5));
      if (event.code === "ArrowRight" && isCompleted) {
        event.preventDefault();
        seekBy(5);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCompleted, seekBy, toggleFullscreen, toggleMute, togglePlay]);
}
