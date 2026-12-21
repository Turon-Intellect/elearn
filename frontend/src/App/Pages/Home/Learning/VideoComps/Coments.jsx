import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { PaperAirplaneIcon } from "@heroicons/react/24/solid";
import { useGetComents } from "../../../../../Hooks/useGetComents";
import { getStoredAccessToken } from "../../../../../services/Users.service.js";
import { ensureApiBase } from "../../../../../services/apiBase.js";
import { createSocketUrl } from "../../../../../services/socketUrl.js";
import { CommentsSkeleton, Skeleton } from "../../../../Companents/Skeleton/Skeleton.jsx";
import CommentListItem from "./CommentListItem.jsx";
import CommentUserModal from "./CommentUserModal.jsx";
import {
  SOCKET_PING_INTERVAL,
  SOCKET_RECONNECT_DELAYS,
  SOCKET_STATUS_META,
  canDeleteComment,
  getStoredCommentIdentityCandidates,
  mergeComments,
  removeCommentById,
  upsertComment,
} from "./commentUtils.js";

const COMMENT_INPUT_MIN_HEIGHT = 36;
const COMMENT_INPUT_MAX_HEIGHT = 132;

function Comments({ vidId }) {
  const api = ensureApiBase();
  const accessToken = getStoredAccessToken();
  const identityCandidates = useMemo(() => getStoredCommentIdentityCandidates(), []);
  const commentInputRef = useRef(null);
  const commentsRef = useRef([]);
  const socketRef = useRef(null);
  const pingIntervalRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const localDeletedCommentIdsRef = useRef(new Set());

  const [page, setPage] = useState(1);
  const [allComments, setAllComments] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [userComment, setUserComment] = useState("");
  const [selectedComment, setSelectedComment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);
  const [socketStatus, setSocketStatus] = useState(accessToken ? "connecting" : "rest");

  const { data, isLoading, isFetching, isError, error } = useGetComents({ id: vidId, page });
  const hasNext = Boolean(data?.next);

  const resizeCommentInput = useCallback(() => {
    const input = commentInputRef.current;
    if (!input) return;

    input.style.height = "auto";
    const nextHeight = Math.min(
      Math.max(input.scrollHeight, COMMENT_INPUT_MIN_HEIGHT),
      COMMENT_INPUT_MAX_HEIGHT,
    );
    input.style.height = `${nextHeight}px`;
    input.style.overflowY = input.scrollHeight > COMMENT_INPUT_MAX_HEIGHT ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    commentsRef.current = allComments;
  }, [allComments]);

  useEffect(() => {
    resizeCommentInput();
  }, [resizeCommentInput, userComment]);

  useEffect(() => {
    setPage(1);
    setAllComments([]);
    setTotalCount(0);
    setUserComment("");
    setSelectedComment(null);
    setDeletingCommentId(null);
    localDeletedCommentIdsRef.current.clear();
    reconnectAttemptRef.current = 0;
    setSocketStatus(accessToken ? "connecting" : "rest");
  }, [accessToken, vidId]);

  useEffect(() => {
    if (!data) return;

    if (Number.isFinite(Number(data?.count))) {
      setTotalCount((previous) =>
        page === 1 || previous === 0 ? Number(data.count) : Math.max(previous, Number(data.count)),
      );
    }

    if (Array.isArray(data?.results)) {
      setAllComments((previous) => mergeComments(previous, data.results));
    }
  }, [data, page]);

  useEffect(() => {
    if (!selectedComment) return;

    const freshComment = commentsRef.current.find(
      (comment) => String(comment?.id) === String(selectedComment.id),
    );

    if (!freshComment) {
      setSelectedComment(null);
      return;
    }

    if (freshComment !== selectedComment) {
      setSelectedComment(freshComment);
    }
  }, [allComments, selectedComment]);

  useEffect(() => {
    if (!vidId || !accessToken || import.meta.env.VITE_DEMO_MODE === "true") {
      setSocketStatus("rest");
      return undefined;
    }

    let isDisposed = false;

    const clearReconnectTimeout = () => {
      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    const clearPingInterval = () => {
      if (pingIntervalRef.current) {
        window.clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
    };

    const closeSocket = () => {
      clearPingInterval();
      const currentSocket = socketRef.current;
      if (!currentSocket) return;

      currentSocket.onopen = null;
      currentSocket.onmessage = null;
      currentSocket.onerror = null;
      currentSocket.onclose = null;

      if (currentSocket.readyState === WebSocket.OPEN || currentSocket.readyState === WebSocket.CONNECTING) {
        currentSocket.close();
      }

      socketRef.current = null;
    };

    const applyCreatedComment = (comment) => {
      if (!comment?.id || Number(comment.video) !== Number(vidId)) return;

      const alreadyExists = commentsRef.current.some(
        (item) => String(item?.id) === String(comment.id),
      );

      setAllComments((previous) => upsertComment(previous, comment));
      setSelectedComment((current) =>
        current?.id && String(current.id) === String(comment.id) ? comment : current,
      );

      if (!alreadyExists) {
        setTotalCount((previous) => previous + 1);
      }
    };

    const applyUpdatedComment = (comment) => {
      if (!comment?.id || Number(comment.video) !== Number(vidId)) return;

      setAllComments((previous) => upsertComment(previous, comment));
      setSelectedComment((current) =>
        current?.id && String(current.id) === String(comment.id) ? comment : current,
      );
    };

    const applyDeletedComment = (comment) => {
      if (!comment?.id) return;

      const commentId = String(comment.id);
      if (localDeletedCommentIdsRef.current.has(commentId)) {
        localDeletedCommentIdsRef.current.delete(commentId);
        return;
      }

      const existedInLoadedState = commentsRef.current.some(
        (item) => String(item?.id) === commentId,
      );
      const loadedCountBeforeDelete = commentsRef.current.length;

      setAllComments((previous) => removeCommentById(previous, commentId));
      setSelectedComment((current) =>
        current?.id && String(current.id) === commentId ? null : current,
      );
      setTotalCount((previous) => {
        if (existedInLoadedState || previous > loadedCountBeforeDelete) {
          return Math.max(0, previous - 1);
        }
        return previous;
      });
    };

    const scheduleReconnect = () => {
      if (isDisposed) return;

      clearReconnectTimeout();
      const delay =
        SOCKET_RECONNECT_DELAYS[
          Math.min(reconnectAttemptRef.current, SOCKET_RECONNECT_DELAYS.length - 1)
        ];
      reconnectAttemptRef.current += 1;
      setSocketStatus("reconnecting");

      reconnectTimeoutRef.current = window.setTimeout(() => {
        connectSocket();
      }, delay);
    };

    const connectSocket = () => {
      if (isDisposed) return;

      clearReconnectTimeout();
      closeSocket();

      const socketUrl = createSocketUrl(
        `/ws/comments/video/${vidId}/?token=${encodeURIComponent(accessToken)}`,
      );

      try {
        setSocketStatus(reconnectAttemptRef.current > 0 ? "reconnecting" : "connecting");
        const socket = new WebSocket(socketUrl);
        socketRef.current = socket;

        socket.onopen = () => {
          if (isDisposed || socketRef.current !== socket) return;

          reconnectAttemptRef.current = 0;
          setSocketStatus("live");
          clearPingInterval();

          pingIntervalRef.current = window.setInterval(() => {
            if (socket.readyState !== WebSocket.OPEN) return;

            try {
              socket.send(JSON.stringify({ type: "ping" }));
            } catch (pingError) {
              console.error("Comments socket ping xatosi:", pingError);
            }
          }, SOCKET_PING_INTERVAL);
        };

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);

            if (payload?.type === "connected") {
              setSocketStatus("live");
              return;
            }

            if (payload?.type === "pong") return;
            if (payload?.type === "comment_created") return applyCreatedComment(payload.comment);
            if (payload?.type === "comment_updated") return applyUpdatedComment(payload.comment);
            if (payload?.type === "comment_deleted") return applyDeletedComment(payload.comment);

            console.info("Comments socket noma'lum event oldi:", payload);
          } catch (messageError) {
            console.error("Comments socket message parse xatosi:", messageError);
          }
        };

        socket.onerror = (socketError) => {
          console.error("Comments socket error:", socketError);
        };

        socket.onclose = (event) => {
          clearPingInterval();
          if (isDisposed || socketRef.current !== socket) return;

          socketRef.current = null;
          if (event.code === 1000) {
            setSocketStatus("rest");
            return;
          }

          console.warn(
            `Comments socket yopildi. code=${event.code} reason=${event.reason || "no-reason"}`,
          );
          scheduleReconnect();
        };
      } catch (connectionError) {
        console.error("Comments socket ulanish xatosi:", connectionError);
        scheduleReconnect();
      }
    };

    connectSocket();
    return () => {
      isDisposed = true;
      clearReconnectTimeout();
      clearPingInterval();
      closeSocket();
    };
  }, [accessToken, vidId]);

  const handleSubmitComment = async () => {
    if (!userComment.trim()) return;

    if (!accessToken) {
      toast.error("Comment yuborish uchun token topilmadi.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await axios.post(
        `${api}/api/comments/`,
        { video: Number(vidId), comment: userComment.trim() },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );

      const createdComment = response.data;
      const alreadyExists = commentsRef.current.some(
        (comment) => String(comment?.id) === String(createdComment?.id),
      );

      setAllComments((previous) => upsertComment(previous, createdComment));
      setSelectedComment((current) =>
        current?.id && String(current.id) === String(createdComment?.id) ? createdComment : current,
      );

      if (!alreadyExists) {
        setTotalCount((previous) => previous + 1);
      }

      setUserComment("");
      toast.success("Izohingiz qo'shildi!");
    } catch (submitError) {
      console.error("Comment yaratishda xatolik:", submitError);
      toast.error(`Xatolik yuz berdi -- ${String(submitError?.message || "Noma'lum xatolik")}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const insertCommentLineBreak = () => {
    const input = commentInputRef.current;
    if (!input) {
      setUserComment((current) => `${current}\n`);
      return;
    }

    const cursorStart = input.selectionStart;
    const cursorEnd = input.selectionEnd;
    const nextComment = `${input.value.slice(0, cursorStart)}\n${input.value.slice(cursorEnd)}`;

    setUserComment(nextComment);
    window.requestAnimationFrame(() => {
      input.selectionStart = cursorStart + 1;
      input.selectionEnd = cursorStart + 1;
      resizeCommentInput();
    });
  };

  const handleCommentKeyDown = (event) => {
    if (event.key !== "Enter" || event.nativeEvent?.isComposing) return;

    if (event.ctrlKey || event.altKey) {
      event.preventDefault();
      insertCommentLineBreak();
      return;
    }

    event.preventDefault();
    void handleSubmitComment();
  };

  const handleDeleteComment = async (commentId) => {
    if (!accessToken) {
      toast.error("Comment o'chirish uchun token topilmadi.");
      return;
    }

    setDeletingCommentId(commentId);

    try {
      await axios.delete(`${api}/api/comments/${commentId}/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      localDeletedCommentIdsRef.current.add(String(commentId));
      const existedInLoadedState = commentsRef.current.some(
        (comment) => String(comment?.id) === String(commentId),
      );

      setAllComments((previous) => removeCommentById(previous, commentId));
      setSelectedComment((current) =>
        current?.id && String(current.id) === String(commentId) ? null : current,
      );

      if (existedInLoadedState) {
        setTotalCount((previous) => Math.max(0, previous - 1));
      }

      toast.success("Comment o'chirildi.");
    } catch (deleteError) {
      console.error("Comment o'chirishda xatolik:", deleteError);
      toast.error("Commentni o'chirishda xatolik yuz berdi.");
    } finally {
      setDeletingCommentId(null);
    }
  };

  const socketMeta = SOCKET_STATUS_META[socketStatus] ?? SOCKET_STATUS_META.rest;
  if (isLoading) return <CommentsSkeleton />;

  return (
    <div className="rounded-[1rem] border border-[#e5e7eb] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_14px_32px_rgba(2,6,23,0.22)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-3.5 w-1 rounded-full bg-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
            Izohlar ({totalCount})
          </h3>
        </div>

        <div className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-semibold ${socketMeta.className}`}>
          {socketMeta.label}
        </div>
      </div>

      <div className="mb-4">
        <div className="flex items-end gap-2 rounded-lg border border-[#e5e7eb] bg-[#fbfcfe] px-3 py-1.5 transition-all focus-within:border-sky-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-sky-500/5 dark:border-slate-800 dark:bg-slate-900/70 dark:focus-within:border-sky-500/45 dark:focus-within:bg-slate-900 dark:focus-within:ring-sky-500/15">
          <textarea
            ref={commentInputRef}
            rows={1}
            value={userComment}
            onChange={(event) => setUserComment(event.target.value)}
            onKeyDown={handleCommentKeyDown}
            placeholder="Dars bo'yicha savol yoki fikringizni yozing..."
            className="custom-scrollbar min-h-9 flex-1 resize-none bg-transparent py-1.5 pr-2 text-sm leading-6 text-slate-700 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={handleSubmitComment}
            disabled={!userComment.trim() || isSubmitting}
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-white transition-all hover:bg-sky-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-white disabled:opacity-70 dark:bg-sky-500/90 dark:hover:bg-sky-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            aria-label="Izoh yuborish"
          >
            <PaperAirplaneIcon className={`h-5 w-5 ${isSubmitting ? "animate-pulse" : ""}`} />
          </button>
        </div>
        <p className="mt-1.5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
          Enter - yuborish, Ctrl/Alt + Enter - yangi qator
        </p>
      </div>

      {isError ? (
        <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
          Commentlarni olishda muammo bo'ldi. Realtime ishlashi mumkin, lekin boshlang'ich ro'yxat yuklanmadi.
          <span className="block pt-1 text-xs opacity-80">
            {error?.response?.data?.detail || error?.message || "Noma'lum xatolik"}
          </span>
        </div>
      ) : null}

      <div className="space-y-3">
        {allComments.length > 0 ? (
          <>
            {allComments.map((comment) => (
              <CommentListItem
                key={comment.id}
                api={api}
                comment={comment}
                canDelete={canDeleteComment(comment, identityCandidates)}
                deletingCommentId={deletingCommentId}
                onDelete={handleDeleteComment}
                onSelect={setSelectedComment}
              />
            ))}

            {isFetching
              ? Array.from({ length: 2 }, (_, index) => (
                  <div key={`comment-skeleton-${index}`} className="flex gap-4">
                    <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                    <div className="flex-1">
                      <div className="w-full rounded-2xl rounded-tl-none border border-[#eef2ff] p-4 dark:border-white/5">
                        <div className="mb-3 flex items-center justify-between gap-4">
                          <Skeleton className="h-4 w-32 rounded-full" />
                          <Skeleton className="h-3 w-20 rounded-full" />
                        </div>
                        <div className="space-y-2">
                          <Skeleton className="h-3 w-full rounded-full" />
                          <Skeleton className="h-3 w-10/12 rounded-full" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              : null}
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-[#e5e7eb] bg-[#fbfcfe] py-6 text-center text-sm font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
            Hozircha izohlar yo'q.
          </div>
        )}
      </div>

      {hasNext ? (
        <div className="mt-5 flex justify-center">
          <button
            onClick={() => setPage((previous) => previous + 1)}
            disabled={isFetching}
            className="rounded-xl border border-[#e5e7eb] px-6 py-2 text-[11px] font-semibold text-slate-600 transition-all hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-800 dark:text-slate-300 dark:hover:border-sky-500/40 dark:hover:text-sky-300"
          >
            {isFetching ? "Yuklanmoqda..." : "Yana yuklash"}
          </button>
        </div>
      ) : null}

      <CommentUserModal comment={selectedComment} api={api} onClose={() => setSelectedComment(null)} />
    </div>
  );
}

export default Comments;
