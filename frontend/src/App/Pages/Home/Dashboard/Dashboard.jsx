import { useMemo } from "react";

import { useGetDashboardSummary } from "../../../../Hooks/useGetDashboardSummary";

import { getStoredUser, normalizeRole } from "./dashboardUtils";
import Card from "./hand/cards";
import LineGraph from "./hand/lineGraph";
import TopCertificate from "./hand/certificates";
import Piechart from "./hand/piechart";
import Carusel from "./hand/carusel";
import Courseprog from "./hand/course_progress";
export default function Dashboard() {
  const role = useMemo(() => normalizeRole(getStoredUser()?.role), []);
  const dashboardQuery = useGetDashboardSummary(role);

  return (
    <div className="m-auto max-w-400 text-slate-900 dark:text-slate-100">
      <div className="mt-5 flex h-200 w-full gap-5">
        <div className="w-1/2">
          <div className="h-1/3">
            <Card dashboardQuery={dashboardQuery.data} />

            <hr className="mb-5 mt-7 border-0 border-t border-[#e5e7eb] dark:border-slate-800" />
          </div>
          <div className="mt-4 h-2/3">
            <LineGraph dashboardQuery={dashboardQuery.data} />
          </div>
        </div>
        <div className="w-1/2">
          <div className="flex h-120 gap-5">
            <div className="w-1/2">
              <Piechart dashboardQuery={dashboardQuery.data} />
            </div>
            <div className="w-1/2">
              <Courseprog dashboardQuery={dashboardQuery.data} />
            </div>
          </div>
          <div className="flex h-76.5 gap-5">
            <div className="w-1/2">
              <Carusel dashboardQuery={dashboardQuery.data} />
            </div>
            <div className="w-1/2">
              <TopCertificate dashboardQuery={dashboardQuery.data} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
