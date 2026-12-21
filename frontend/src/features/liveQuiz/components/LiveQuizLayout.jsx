import {
  PlusCircleIcon,
  RectangleGroupIcon,
  RocketLaunchIcon,
} from "@heroicons/react/24/outline";
import { NavLink, Outlet } from "react-router-dom";
import {
  canManageLiveQuiz,
  getStoredLiveQuizUser,
  getLiveQuizUserDisplayName,
  getLiveQuizUserRole,
} from "../utils/liveQuizAuth.js";
import { cn } from "../utils/liveQuizFormatters.js";
import {
  liveQuizAccentCardClass,
  liveQuizBodyClass,
  liveQuizButtonSecondaryClass,
  liveQuizChipClass,
  liveQuizHeadingClass,
  liveQuizMutedClass,
  liveQuizShellClass,
  liveQuizSoftCardClass,
  liveQuizThemeClass,
} from "../utils/liveQuizStyles.js";
import { LiveQuizAuthGuard } from "./LiveQuizStates.jsx";

const navItems = [
  {
    to: "/live-quiz",
    label: "Dashboard",
    icon: RectangleGroupIcon,
    roles: "all",
  },
  {
    to: "/live-quiz/create",
    label: "Test yaratish",
    icon: PlusCircleIcon,
    roles: "manage",
  },
  {
    to: "/live-quiz/join",
    label: "O'yinga qo'shilish",
    icon: RocketLaunchIcon,
    roles: "all",
  },
];

export default function LiveQuizLayout() {
  const user = getStoredLiveQuizUser();
  const canManage = canManageLiveQuiz(user);
  const visibleItems = navItems.filter((item) => item.roles === "all" || canManage);

  return (
    <div className={liveQuizThemeClass}>
      <div className="app-shell app-shell-gutter relative z-10 py-6">
        <LiveQuizAuthGuard>
          <section className={cn(liveQuizShellClass, "overflow-hidden p-5 md:p-6")}>
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="max-w-3xl">
                  <div className="flex items-center gap-2">
                    <span className="block h-5 w-1 rounded-full bg-cyan-400" />
                    <p className={cn("text-[10px] font-bold uppercase tracking-[0.24em]", liveQuizMutedClass)}>
                      Jonli test maydoni
                    </p>
                  </div>
                  <h1 className={cn(" text-[1.9rem] font-semibold tracking-tight md:text-[2.25rem]", liveQuizHeadingClass)}>
                    Jonli test
                  </h1>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[440px]">
                  <div className={cn(liveQuizSoftCardClass, "rounded-xl px-4 py-4")}>
                    <p className={cn("text-[10px] font-bold uppercase tracking-[0.18em]", liveQuizMutedClass)}>
                      Tizimga kirgan
                    </p>
                    <p className={cn("mt-2 text-base font-semibold", liveQuizHeadingClass)}>
                      {getLiveQuizUserDisplayName(user)}
                    </p>
                  </div>

                  <div className={cn(liveQuizAccentCardClass, "rounded-xl px-4 py-4")}>
                    <p className={cn("text-[10px] font-bold uppercase tracking-[0.18em]", liveQuizMutedClass)}>
                      Ruxsat darajasi
                    </p>
                    <p className={cn("mt-2 text-base font-semibold", liveQuizHeadingClass)}>
                      {getLiveQuizUserRole(user) == "student" ? "Kursant" : getLiveQuizUserRole(user) == "teacher" ? "O'qituvchi" : getLiveQuizUserRole(user) == "admin" ? "Admin" : "noma'lum"}
                    </p>
                  </div>
                </div>
              </div>

              <nav className="flex flex-wrap gap-2 border-t border-[#eef2f7] pt-5 dark:border-slate-800">
                {visibleItems.map((item) => {
                  const Icon = item.icon;

                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === "/live-quiz"}
                    className={({ isActive }) =>
                      cn(
                        liveQuizButtonSecondaryClass,
                        "min-h-0 rounded-lg px-4 py-3 text-xs",
                        isActive
                          ? "border-[#cfe0ff] bg-[#eef4ff] text-[#163f8f] dark:border-sky-500/30 dark:bg-[#163f8f]/16 dark:text-sky-300"
                          : "",
                        )
                      }
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          </section>

          <main className="mt-6">
            <Outlet />
          </main>
        </LiveQuizAuthGuard>
      </div>
    </div>
  );
}


