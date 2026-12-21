import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useAnimationFrame, useMotionValue } from "framer-motion";

const CARD_WIDTH = 320;
const GAP = 16;
const STEP = CARD_WIDTH + GAP;
const SPEED = 22;

function Carusel({ dashboardQuery }) {
  const courses = dashboardQuery?.rating_leaderboard?.top_courses ?? [];
  const items = useMemo(() => [...courses, ...courses], [courses]);

  const x = useMotionValue(0);
  const [isDragging, setIsDragging] = useState(false);
  const resumeTimeoutRef = useRef(null);

  const loopWidth = courses.length * STEP;

  const normalizeX = (value) => {
    if (!loopWidth) return 0;

    let next = value;

    while (next <= -loopWidth) next += loopWidth;
    while (next > 0) next -= loopWidth;

    return next;
  };

  useAnimationFrame((_, delta) => {
    if (!loopWidth || isDragging) return;

    const current = x.get();
    const next = normalizeX(current - (SPEED * delta) / 1000);
    x.set(next);
  });

  useEffect(
    () => () => {
      if (resumeTimeoutRef.current) {
        clearTimeout(resumeTimeoutRef.current);
      }
    },
    [],
  );

  const handleDragStart = () => {
    if (resumeTimeoutRef.current) {
      clearTimeout(resumeTimeoutRef.current);
    }
    setIsDragging(true);
  };

  const handleDragEnd = () => {
    const fixed = normalizeX(x.get());
    x.set(fixed);

    if (resumeTimeoutRef.current) {
      clearTimeout(resumeTimeoutRef.current);
    }

    resumeTimeoutRef.current = setTimeout(() => {
      setIsDragging(false);
    }, 1000);
  };

  if (!courses.length) {
    return (
      <div className="w-full rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
        <div className="text-sm text-[#8b95a7] dark:text-slate-400">Ma'lumot topilmadi</div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
      <div className="flex items-center gap-2 px-6 py-4">
        <span className="block h-5 w-1 rounded-full bg-cyan-400" />
        <h2 className="text-base font-semibold text-gray-700 dark:text-slate-200">
          Eng yaxshi kurslar
        </h2>
      </div>

      <div className="overflow-hidden px-6 pb-6">
        <motion.div
          className="flex cursor-grab gap-4 active:cursor-grabbing"
          style={{ x }}
          drag="x"
          dragElastic={0.02}
          dragMomentum={true}
          dragConstraints={{
            left: -loopWidth * 2,
            right: loopWidth,
          }}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          {items.map((course, index) => (
            <div
              key={`${course.course_id}-${index}`}
              className="min-w-[320px] max-w-[320px] rounded-2xl border border-[#eef2f7] bg-[#fbfcfe] p-4 transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/75 dark:hover:shadow-[0_18px_36px_rgba(2,6,23,0.28)]"
            >
              <div className="flex items-start gap-4">
                <img
                  src={course.course_img}
                  alt={course.course_title}
                  className="h-16 w-20 shrink-0 rounded-sm bg-[#eef2f7] object-cover dark:bg-slate-900"
                />

                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[17px] font-semibold text-[#1f2937] dark:text-white">
                    {course.course_title}
                  </h3>

                  <p className="mt-1 line-clamp-2 text-[14px] text-[#8b95a7] dark:text-slate-400">
                    {course.category_title}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-[#eef2f7] pt-4 dark:border-slate-800">
                <StarRow rating={course.avg_rating} />

                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <p className="text-[12px] uppercase tracking-wide text-[#94a3b8] dark:text-slate-500">
                      O'rtacha rating
                    </p>
                    <p className="mt-1 text-[20px] font-bold text-[#1f2937] dark:text-white">
                      {Number(course.avg_rating ?? 0).toFixed(1)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[12px] uppercase tracking-wide text-[#94a3b8] dark:text-slate-500">
                      Reytinglar soni
                    </p>
                    <p className="mt-1 text-[20px] font-bold text-[#1f2937] dark:text-white">
                      {course.ratings_count ?? 0}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}

function StarRow({ rating = 0 }) {
  const rounded = Math.round(rating);

  return (
    <div className="flex items-center gap-1 text-[22px] leading-none">
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={star <= rounded ? "text-[#f5b301]" : "text-[#9ca3af] dark:text-slate-600"}
        >
          {"\u2605"}
        </span>
      ))}
    </div>
  );
}

export default Carusel;
