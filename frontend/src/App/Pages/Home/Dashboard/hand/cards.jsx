import {
  UsersIcon,
  UserGroupIcon,
  AcademicCapIcon,
  BuildingLibraryIcon,
  BookOpenIcon,
  PlayCircleIcon,
} from "@heroicons/react/24/outline";
import CountUp from "react-countup";

function Card({ dashboardQuery }) {
  const cards = [
    {
      title: "Foydalanuvchilar",
      value: dashboardQuery?.platform_kpi?.total_users ?? 0,
      icon: UsersIcon,
      iconBg: "bg-violet-500",
    },
    {
      title: "Faol kursantlar",
      value:
        dashboardQuery?.platform_kpi?.login_activity_last_30_days?.role_breakdown?.student
          ?.unique_users ?? 0,
      icon: UserGroupIcon,
      iconBg: "bg-sky-500",
    },
    {
      title: "Faol o'qituvchilar",
      value:
        dashboardQuery?.platform_kpi?.login_activity_last_30_days?.role_breakdown?.teacher
          ?.unique_users ?? 0,
      icon: AcademicCapIcon,
      iconBg: "bg-amber-500",
    },
    {
      title: "Jami kafedralar",
      value: dashboardQuery?.content_kpi?.categories ?? 0,
      icon: BuildingLibraryIcon,
      iconBg: "bg-emerald-500",
    },
    {
      title: "Jami kurslar",
      value: dashboardQuery?.content_kpi?.courses ?? 0,
      icon: BookOpenIcon,
      iconBg: "bg-pink-400",
    },
    {
      title: "Jami videolar",
      value: dashboardQuery?.content_kpi?.videos ?? 0,
      icon: PlayCircleIcon,
      iconBg: "bg-cyan-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((item, index) => {
          const Icon = item.icon;

          return (
            <div
              key={index}
              className="card flex h-23.75 items-center justify-between rounded-lg border border-[#e5e7eb] bg-white px-3 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_16px_36px_rgba(2,6,23,0.24)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg ${item.iconBg} shadow-lg shadow-black/5 dark:shadow-black/20`}
                >
                  <Icon className="size-7 shrink-0 text-white" />
                </div>

                <div className="min-w-0">
                  <h3 className="text-2xl font-bold leading-none text-[#1f2937] dark:text-white">
                    <CountUp end={item.value} duration={1.5} separator=" " />
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[.875rem] font-medium capitalize tracking-wide text-gray-600 dark:text-slate-400">
                    {item.title}
                  </p>
                </div>
              </div>

              {/* <span className="w-4 flex justify-center text-sm font-semibold text-emerald-500 shrink-0">
                вЂў
              </span> */}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Card;
