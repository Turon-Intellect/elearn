import { useEffect } from "react";
import CommentAvatar from "./CommentAvatar.jsx";
import { formatCommentUserRole, getCommentUserMeta, resolveCommentImage } from "./commentUtils.js";

export default function CommentUserModal({ comment, api, onClose }) {
  useEffect(() => {
    if (!comment) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [comment, onClose]);

  if (!comment) return null;

  const userMeta = getCommentUserMeta(comment.user);
  const userImage = resolveCommentImage(comment.user_image, api);
  const roleLabel = formatCommentUserRole(userMeta.role);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-[0_24px_70px_rgba(15,23,42,0.24)] dark:border-slate-800 dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative bg-[#fbfcfe] px-6 pb-6 pt-8 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-xl border border-[#e5e7eb] bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 transition hover:border-sky-200 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-sky-500/30 dark:hover:text-sky-300"
          >
            Yopish
          </button>

          <div className="flex flex-col items-center text-center">
            <CommentAvatar src={userImage} name={userMeta.name} className="h-44 w-44" fallbackClassName="text-5xl" />
            <h3 className="mt-4 text-2xl font-semibold text-slate-900 dark:text-white">
              {userMeta.name}
              {roleLabel ? (
                <span className="ml-2 text-base font-medium text-slate-500 dark:text-slate-400">
                  - {roleLabel}
                </span>
              ) : null}
            </h3>
          </div>
        </div>

        <div className="space-y-5 px-6 py-6">
          <div className="rounded-xl border border-[#e5e7eb] bg-[#fbfcfe] p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">Oxirgi comment</p>
            <p className="mt-3 text-sm leading-7 text-slate-700 dark:text-slate-300">
              {comment.comment || "Comment yo'q"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
