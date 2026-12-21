import React, { useState, useEffect } from "react";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

const VideoRatingInput = ({ selectedVideo }) => {
  const [userRating, setUserRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const queryClient = useQueryClient();
  const { idCourse } = useParams();
  const api = import.meta.env.VITE_API_URL;

  // Video o'zgarganda eski reytingni yuklash
  useEffect(() => {
    if (selectedVideo?.user_rating) {
      setUserRating(selectedVideo.user_rating);
    } else {
      setUserRating(0);
    }
  }, [selectedVideo]);

  const ratingMutation = useMutation({
    mutationFn: async (rate) => {
      const tokenRaw = localStorage.getItem("token");
      if (!tokenRaw) {
        throw new Error("Token topilmadi");
      }

      const accessToken = JSON.parse(tokenRaw)?.access;
      if (!accessToken) {
        throw new Error("Token yaroqsiz");
      }

      if (!selectedVideo?.id) {
        throw new Error("Video topilmadi");
      }

      return axios.post(
        `${api}/api/ratings/`,
        { video: selectedVideo.id, rating: rate },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );
    },
    onSuccess: async () => {
      toast.success("Successful");
      await queryClient.invalidateQueries({
        queryKey: ["getVideos", idCourse],
      });
    },
    onError: async (err) => {
      console.error("Rating error:", err);
      toast.error(err?.response?.data?.message || err?.message || "Xatolik");
      await queryClient.invalidateQueries({
        queryKey: ["getVideos", idCourse],
      });
    },
  });

  return (
    <div className="flex shrink-0 items-center gap-3">
      <div className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-sky-700 dark:text-sky-300">
          Baholash
        </span>
        <span className="block max-w-[8.5rem] truncate text-xs font-medium leading-4 text-slate-500 dark:text-slate-400">
          {userRating > 0 ? "Fikringiz qabul qilindi" : "Dars sifatini baholang"}
        </span>
      </div>

      <div
        className="flex items-center gap-0.5"
        onMouseLeave={() => setHoverRating(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const isHovered = star <= hoverRating;
          const isSelected = star <= userRating;
          const isOldValue = isSelected && hoverRating > 0;

          return (
            <button
              key={star}
              type="button"
              disabled={ratingMutation.isPending || !selectedVideo?.id}
              onMouseEnter={() => setHoverRating(star)}
              onClick={() => {
                if (ratingMutation.isPending || !selectedVideo?.id) return;
                setUserRating(star);
                ratingMutation.mutate(star);
              }}
              className="group/star relative rounded-md p-0.5 transition-transform hover:bg-sky-50 active:scale-90 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-sky-500/10"
              aria-label={`${star} yulduz bilan baholash`}
            >
              <svg
                className={`h-5 w-5 transition-all duration-300 ease-out ${
                  isHovered
                    ? "text-yellow-400 fill-yellow-400 scale-110 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]"
                    : isOldValue
                    ? "text-yellow-500/40 fill-yellow-500/20 scale-100"
                    : isSelected
                    ? "text-yellow-500 fill-yellow-500"
                    : "text-slate-300 dark:text-slate-700 fill-transparent hover:text-slate-400"
                }`}
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={isHovered || isSelected ? "0" : "1.5"}
                  stroke="currentColor"
                  d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                />
              </svg>
              {star === userRating && hoverRating > 0 && (
                <span className="absolute right-0 top-0 flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-white bg-sky-500 dark:border-black"></span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default VideoRatingInput;


