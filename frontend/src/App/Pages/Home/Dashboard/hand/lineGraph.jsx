import { useContext, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  XMarkIcon,
  UserCircleIcon,
  ArrowRightEndOnRectangleIcon,
  UsersIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";
import MediaPreviewModal from "../../../../Companents/Media/MediaPreviewModal.jsx";
import { ThemeContext } from "../../../../../Context/Theme/ThemeContext";
import { formatNumber } from "../dashboardUtils";

function LineGraph({ dashboardQuery }) {
  const { state: themeState } = useContext(ThemeContext);
  const isDark = themeState === "dark";
  const [selectedDay, setSelectedDay] = useState(null);
  const [openedMedia, setOpenedMedia] = useState(null);

  const rawSeries =
    dashboardQuery?.platform_kpi?.login_activity_last_30_days?.series ?? [];

  const stats = dashboardQuery?.platform_kpi?.login_activity_last_30_days ?? {};

  const chartData = useMemo(
    () =>
      rawSeries.map((item) => ({
        ...item,
        label: formatShortDate(item.date),
      })),
    [rawSeries],
  );

  const totalLogins = stats?.total_logins ?? 0;
  const totalUniqueUsers = stats?.unique_users ?? 0;
  const peakDayLogins = stats?.peak_day?.logins ?? 0;

  const chartInfo = useMemo(
    () => [
      {
        id: 1,
        title: "Jami kirishlar",
        value: formatNumber(totalLogins),
        icon: ArrowRightEndOnRectangleIcon,
        iconColor: "text-sky-500 dark:text-sky-300",
      },
      {
        id: 2,
        title: "Foydalanuvchilar",
        value: formatNumber(totalUniqueUsers),
        icon: UsersIcon,
        iconColor: "text-violet-500 dark:text-violet-300",
      },
      {
        id: 3,
        title: "Kunlik eng yuqori kirishlar",
        value: formatNumber(peakDayLogins),
        icon: TrophyIcon,
        iconColor: "text-slate-700 dark:text-slate-200",
      },
    ],
    [peakDayLogins, totalLogins, totalUniqueUsers],
  );

  const chartColors = useMemo(
    () => ({
      grid: isDark ? "#1e293b" : "#eef2f7",
      axis: isDark ? "#94a3b8" : "#7c8799",
      activeDotStroke: isDark ? "#020617" : "#ffffff",
    }),
    [isDark],
  );

  const renderActiveDot = (color) => (props) => {
    const { cx, cy, payload } = props;

    return (
      <circle
        cx={cx}
        cy={cy}
        r={6}
        fill={color}
        stroke={chartColors.activeDotStroke}
        strokeWidth={2}
        style={{ cursor: "pointer", outline: "none" }}
        onClick={(event) => {
          event.stopPropagation();
          setSelectedDay(payload);
        }}
      />
    );
  };

  return (
    <>
      <div className="w-full overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
        <div className="flex items-center justify-between px-6 pb-4 pt-5">
          <div className="flex items-center gap-2">
            <span className="block h-5 w-1 rounded-full bg-cyan-400" />
            <h2 className="text-base font-semibold text-gray-700 dark:text-slate-200">
              Platforma aktivligi
            </h2>
          </div>
        </div>

        <div className="mb-2 grid grid-cols-1 gap-2 px-2 sm:grid-cols-2 xl:grid-cols-3">
          {chartInfo.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.id}
                className="rounded-lg border border-slate-200/80 bg-white p-2 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none dark:hover:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {item.value}
                  </p>
                  <Icon className={`size-7 ${item.iconColor}`} />
                </div>

                <p className="truncate text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">
                  {item.title}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-3">
        <div className="h-88 w-full rounded-lg border border-[#e5e7eb] bg-white py-4 pl-2 pr-1 shadow-md [&_*:focus]:outline-none [&_*:focus]:ring-0 dark:border-slate-800 dark:bg-slate-950/80 dark:shadow-[0_18px_40px_rgba(2,6,23,0.28)]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
              style={{ cursor: "pointer", outline: "none" }}
            >
              <CartesianGrid
                vertical={false}
                stroke={chartColors.grid}
                strokeDasharray="0"
              />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: chartColors.axis }}
                dy={10}
              />

              <YAxis
                width={28}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: chartColors.axis }}
                domain={[0, "dataMax + 5"]}
                allowDecimals={false}
              />

              <Tooltip content={<CustomTooltip isDark={isDark} />} />

              <Line
                type="monotone"
                dataKey="unique_users"
                name="Unique Users"
                stroke="#8b5cf6"
                strokeWidth={2.5}
                dot={false}
                activeDot={renderActiveDot("#8b5cf6")}
              />

              <Line
                type="monotone"
                dataKey="logins"
                name="Logins"
                stroke="#20b7f0"
                strokeWidth={2.5}
                dot={false}
                activeDot={renderActiveDot("#20b7f0")}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {selectedDay ? (
        <UsersModal
          selectedDay={selectedDay}
          onClose={() => setSelectedDay(null)}
          onOpenImage={setOpenedMedia}
        />
      ) : null}

      <MediaPreviewModal media={openedMedia} onClose={() => setOpenedMedia(null)} />
    </>
  );
}

function CustomTooltip({ active, payload, label, isDark }) {
  if (!active || !payload?.length) return null;

  const point = payload[0]?.payload;

  return (
    <div
      className={`rounded-xl border px-3 py-2 shadow-lg ${
        isDark
          ? "border-slate-700 bg-slate-950/95 shadow-[0_18px_40px_rgba(2,6,23,0.45)]"
          : "border-[#e5e7eb] bg-white"
      }`}
    >
      <p className={`text-[12px] font-semibold ${isDark ? "text-white" : "text-[#111827]"}`}>
        {label}
      </p>
      <p className="mt-1 text-[12px] text-[#8b5cf6]">
        Foydalanuvchilar: {point?.unique_users ?? 0}
      </p>
      <p className="text-[12px] text-[#20b7f0]">Kirishlar: {point?.logins ?? 0}</p>
      <p className={`mt-1 text-[11px] ${isDark ? "text-slate-400" : "text-[#9ca3af]"}`}>
        Foydalanuvchilarni ko'rish uchun nuqtani bosing
      </p>
    </div>
  );
}

function UsersModal({ selectedDay, onClose, onOpenImage }) {
  const users = selectedDay?.users ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_24px_60px_rgba(2,6,23,0.55)]">
        <div className="flex items-start justify-between border-b border-[#eef2f7] px-6 py-5 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-[#1f2937] dark:text-white">
              {formatLongDate(selectedDay?.date)}
            </h3>
            <p className="mt-1 text-sm text-[#8b95a7] dark:text-slate-400">
              Shu kundagi tizimga kirgan foydalanuvchilar
            </p>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#8b95a7] transition hover:bg-[#f3f4f6] hover:text-[#111827] dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-dashed border-[#e5e7eb] px-6 py-4 dark:border-slate-800 md:grid-cols-3">
          <ModalStatCard
            title="Kirishlar"
            value={selectedDay?.logins ?? 0}
            color="bg-[#20b7f0]"
          />
          <ModalStatCard
            title="Foydalanuvchilar"
            value={selectedDay?.unique_users ?? 0}
            color="bg-[#8b5cf6]"
          />
          <ModalStatCard
            title="Foydalanuvchilar ro'yxati"
            value={users.length}
            color="bg-emerald-500"
          />
        </div>

        <div className="dashboard-scrollbar max-h-[55vh] overflow-y-auto px-6 py-5">
          {users.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#dbe3ee] bg-[#fafbfd] p-8 text-center text-sm text-[#8b95a7] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
              Bu kunda foydalanuvchilar yo'q.
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((user, index) => (
                <div
                  key={`${user.user_id}-${index}`}
                  className="flex items-start gap-4 rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[#eef2f7] dark:bg-slate-900">
                    {user?.image ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenImage?.({
                            rasm: user.image,
                            title: user.full_name || "Foydalanuvchi rasmi",
                          })
                        }
                        className="h-full w-full cursor-zoom-in"
                        aria-label={`${user.full_name || "Foydalanuvchi"} rasmini kattalashtirish`}
                      >
                        <img
                          src={user.image}
                          alt={user.full_name || "user"}
                          className="h-full w-full object-cover object-top"
                        />
                      </button>
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <UserCircleIcon className="h-8 w-8 text-[#94a3b8] dark:text-slate-500" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-[#1f2937] dark:text-white">
                        {user?.full_name || "Noma'lum foydalanuvchi"}
                      </h4>
                      <span className="rounded-full border border-indigo-200/80 bg-[#eef2ff] px-2.5 py-1 text-[11px] font-semibold uppercase text-[#6366f1] dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-200">
                        {user?.role === "teacher"
                          ? "O'qituvchi"
                          : user?.role === "admin"
                            ? "Admin"
                            : "Kursant"}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-1 gap-2 text-sm text-[#6b7280] dark:text-slate-300 md:grid-cols-2">
                      <p>
                        <span className="font-semibold text-[#374151] dark:text-slate-200">
                          HEMIS ID:
                        </span>{" "}
                        {user?.hemis_id || "-"}
                      </p>
                      <p>
                        <span className="font-semibold text-[#374151] dark:text-slate-200">
                          Kirishlar soni:
                        </span>{" "}
                        {user?.login_count ?? 0}
                      </p>
                      <p>
                        <span className="font-semibold text-[#374151] dark:text-slate-200">
                          Birinchi kirish:
                        </span>{" "}
                        {formatDateTime(user?.first_login_at)}
                      </p>
                      <p>
                        <span className="font-semibold text-[#374151] dark:text-slate-200">
                          Oxirgi kirish:
                        </span>{" "}
                        {formatDateTime(user?.last_login_at)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ModalStatCard({ title, value, color }) {
  return (
    <div className="rounded-xl border border-[#eef2f7] bg-[#fbfcfe] p-4 dark:border-slate-800 dark:bg-slate-900/80">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        <span className="text-[12px] font-semibold uppercase tracking-wide text-[#94a3b8] dark:text-slate-500">
          {title}
        </span>
      </div>
      <p className="mt-2 text-xl font-bold text-[#1f2937] dark:text-white">{value}</p>
    </div>
  );
}

function formatShortDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

function formatLongDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);

  return date.toLocaleDateString("uz-UZ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDateTime(dateString) {
  if (!dateString) return "-";
  const date = new Date(dateString);

  return date.toLocaleString("uz-UZ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default LineGraph;
