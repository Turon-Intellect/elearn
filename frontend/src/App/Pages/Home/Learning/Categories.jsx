import { Link, useNavigate } from "react-router-dom";
import { useGetAllCategories } from "../../../../Hooks/useGetAllCategories";
import { useContext } from "react";
import { CatContext } from "../../../../Context/CatId/CatContext";
import { CategoriesSkeleton } from "../../../Companents/Skeleton/Skeleton.jsx";

const pagePanelClassName =
  "overflow-hidden rounded-[1.75rem] border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]";

const categoryCardClassName =
  "group flex h-full min-h-[27rem] cursor-pointer flex-col overflow-hidden rounded-[1.35rem] border border-[#e5e7eb] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-[0_22px_55px_rgba(15,23,42,0.10)] dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-sky-500/30 dark:hover:shadow-[0_22px_55px_rgba(2,6,23,0.32)]";

const actionButtonClassName =
  "mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition-colors duration-300 hover:bg-sky-500 active:scale-[0.98] dark:bg-white dark:text-slate-950 dark:hover:bg-sky-400 dark:hover:text-white";

function Categories() {
  const { data, isLoading, isError, error } = useGetAllCategories();
  const { dispatch } = useContext(CatContext);
  const navigate = useNavigate();
  if (isLoading) return <CategoriesSkeleton />;
  if (isError) {
    return (
      <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-slate-100">
        <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
          <div className={`${pagePanelClassName} p-6`}>
            <p className="text-sm font-semibold text-rose-500">
              Error: {error.message}
            </p>
          </div>
        </main>
      </div>
    );
  }

  const handleCardClick = (id) => {
    dispatch({
      type: "setValue",
      payload: id,
    });
    navigate("courses/" + id);
  };

  return (
    <div className="min-h-screen bg-transparent text-slate-900 transition-colors duration-500 dark:text-slate-100">
      <main className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-8">
        <div className={pagePanelClassName}>
          <div className="flex flex-col gap-4 border-b border-[#eef2f7] px-5 py-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between md:px-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="block h-4 w-1 rounded-full bg-cyan-400" />
                <h1 className="text-[1.95rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                  Kafedralar
                </h1>
              </div>
            </div>

            <Link to="/intellect/library" className="rounded-xl border border-blue-200 px-4 py-3 text-sm font-semibold text-blue-700 dark:text-blue-300">Mavjud video va testlar</Link>
            <button
              onClick={() => navigate("/")}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#e5e7eb] bg-white text-slate-700 shadow-sm transition-colors hover:bg-[#fafbfd] dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2.2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
                />
              </svg>
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {data?.map((category) => {
            const starsCount = Math.round(category.average_rating || 0);
            const formattedRating = (
              Math.floor((category.average_rating || 0) * 10) / 10
            ).toFixed(1);

            return (
              <div
                key={category.id}
                onClick={() => handleCardClick(category.id)}
                className={categoryCardClassName}
              >
                <div className="p-3.5 pb-0">
                  <div className="relative h-44 overflow-hidden rounded-[1rem] bg-slate-100 dark:bg-slate-900">
                    <img
                      src={category.img}
                      alt={category.title}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-slate-950/35 via-slate-950/5 to-transparent" />
                  </div>
                </div>

                <div className="flex grow flex-col justify-between px-5 pb-5 pt-4">
                  <div>
                    <h3 className="line-clamp-3 text-lg font-semibold leading-snug text-slate-900 transition-colors duration-300 group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-300">
                      {category.title}
                    </h3>
                    <div className="mt-4 h-px w-full bg-[#eef2f7] dark:bg-slate-800" />
                  </div>

                  <div>
                    <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[#eef2f7] bg-[#fbfcfe] px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center gap-0.5">
                        {[...Array(5)].map((_, index) => (
                          <svg
                            key={index}
                            className={`h-4 w-4 ${
                              index < starsCount
                                ? "fill-amber-400 text-amber-400"
                                : "fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700"
                            } transition-colors duration-300`}
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                          >
                            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                          </svg>
                        ))}
                      </div>
                      <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                        {category.average_rating > 0 ? formattedRating : "0.0"}
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCardClick(category.id);
                      }}
                      className={actionButtonClassName}
                    >
                      Kurslarni ko`rish
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default Categories;


