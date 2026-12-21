import { XMarkIcon } from "@heroicons/react/24/outline";

export default function MediaPreviewModal({ media, onClose, videoRef = null }) {
  if (!media) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6">
      <button
        type="button"
        aria-label="Media oynasini yopish"
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 text-white sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-medium text-white/55">
              {media.video ? "Video preview" : "Rasm preview"}
            </p>
            <h2 className="mt-1 truncate text-lg font-semibold">{media.title || "Media"}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/5 text-white transition hover:bg-white/10"
            aria-label="Yopish"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[80vh] overflow-auto bg-black">
          {media.video ? (
            <video
              ref={videoRef}
              src={media.video}
              poster={media?.rasm || undefined}
              controls
              autoPlay={!videoRef}
              playsInline
              preload="auto"
              className="max-h-[80vh] w-full bg-black object-contain"
            />
          ) : (
            <img
              src={media.rasm}
              alt={media.title || "Media image"}
              className="max-h-[80vh] w-full bg-black object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
