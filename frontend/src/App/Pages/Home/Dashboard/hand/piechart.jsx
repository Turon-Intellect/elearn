import { useState } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { AcademicCapIcon, BookOpenIcon } from "@heroicons/react/24/outline";
import CountUp from "react-countup";

function Piechart({ dashboardQuery }) {
  const [activeIndex, setActiveIndex] = useState(0);

  const totalUsers = dashboardQuery?.platform_kpi?.total_users ?? 0;
  const studentCount = dashboardQuery?.platform_kpi?.roles?.student ?? 0;
  const teacherCount = dashboardQuery?.platform_kpi?.roles?.teacher ?? 0;

  const data = [
    { name: "Kursantlar", value: studentCount, color: "#20b7f0" },
    { name: "Professor-o'qituvchilar", value: teacherCount, color: "#8b5cf6" },
  ];

  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
      <div className="flex items-center justify-between px-6 pb-4 pt-5">
        <div className="flex items-center gap-2">
          <span className="block h-5 w-1 rounded-full bg-cyan-400" />
          <h2 className="text-base font-semibold text-gray-700 dark:text-slate-200">
            Foydalanuvchilar
          </h2>
        </div>
      </div>

      <div className="border-t border-gray-100 px-4 py-4 dark:border-slate-800">
        <div className="relative mx-auto h-64 w-full max-w-[320px] [&_*:focus]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart style={{ outline: "none" }}>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={78}
                outerRadius={108}
                activeIndex={activeIndex}
                activeOuterRadius={116}
                stroke="none"
                onMouseEnter={(_, index) => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(-1)}
                style={{ outline: "none" }}
              >
                {data.map((entry, index) => (
                  <Cell
                    key={index}
                    fill={entry.color}
                    stroke="none"
                    style={{
                      outline: "none",
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      filter: activeIndex === index ? "brightness(0.95)" : "none",
                    }}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-semibold text-gray-700 dark:text-slate-300">Jami</span>
            <span className="text-3xl font-bold text-[#1f2937] dark:text-white">
              <CountUp end={totalUsers} duration={1.5} separator=" " />
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 border-t border-gray-100 dark:border-slate-800">
        <div className="border-r border-gray-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <AcademicCapIcon className="size-5 text-blue-500 dark:text-blue-300" />
            <p className="text-base font-medium text-gray-600 dark:text-slate-300">Kursantlar</p>
          </div>
          <span className="text-2xl font-bold text-[#1f2937] dark:text-white">
            <CountUp end={studentCount} duration={1.5} separator=" " />
          </span>
        </div>

        <div className="px-6 py-5">
          <div className="flex items-center gap-2">
            <BookOpenIcon className="size-5 stroke-2 text-indigo-500 dark:text-indigo-300" />
            <p className="text-base font-medium text-gray-600 dark:text-slate-300">
              O'qituvchilar
            </p>
          </div>
          <span className="text-[22px] font-bold text-[#1f2937] dark:text-white">
            <CountUp end={teacherCount} duration={1.5} separator=" " />
          </span>
        </div>
      </div>
    </div>
  );
}

export default Piechart;
