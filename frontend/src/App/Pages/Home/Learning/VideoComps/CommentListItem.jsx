import { TrashIcon } from "@heroicons/react/24/outline";
import CommentAvatar from "./CommentAvatar.jsx";
import {
  formatCommentUserRole,
  formatDate,
  getCommentUserMeta,
  resolveCommentImage,
} from "./commentUtils.js";

export default function CommentListItem({
  api,
  comment,
  canDelete,
  deletingCommentId,
  onDelete,
  onSelect,
}) {
  const userMeta = getCommentUserMeta(comment.user);
  const userImage = resolveCommentImage(comment.user_image, api);
  const isDeleting = deletingCommentId === comment.id;
  const roleLabel = formatCommentUserRole(userMeta.role);

  return (
    <div className="group flex gap-3 animate-in fade-in duration-500">
      <button
        type="button"
        onClick={() => onSelect(comment)}
        className="shrink-0 rounded-full outline-none transition hover:scale-[1.04] focus-visible:ring-4 focus-visible:ring-sky-500/15"
      >
        <CommentAvatar src={userImage} name={userMeta.name} />
      </button>

      <div className="flex-1">
        <div className="w-full rounded-lg rounded-tl-none border border-[#e5e7eb] bg-[#fbfcfe] px-3 py-2.5 transition-colors group-hover:border-sky-200 group-hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:group-hover:border-sky-500/35 dark:group-hover:bg-slate-900">
          <div className="mb-1.5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-white">
                {userMeta.name}
                {roleLabel ? (
                  <span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    - {roleLabel}
                  </span>
                ) : null}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {formatDate(comment.created_at)}
              </span>
              {canDelete ? (
                <button
                  type="button"
                  onClick={() => void onDelete(comment.id)}
                  disabled={isDeleting}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:border-rose-500/20 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                  aria-label="Commentni o'chirish"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
          <p
            className="w-full whitespace-pre-wrap text-[13px] leading-6 text-slate-700 dark:text-slate-300"
            style={{ overflowWrap: "anywhere" }}
          >
            {comment.comment}
          </p>
        </div>
      </div>
    </div>
  );
}
