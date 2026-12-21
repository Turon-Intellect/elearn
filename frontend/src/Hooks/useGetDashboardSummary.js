import { useQuery } from "@tanstack/react-query";
import DashboardService from "../services/Dashboard.service";

export const useGetDashboardSummary = (role) => {
  return useQuery({
    queryKey: ["dashboardSummary", role],
    enabled: Boolean(role),
    queryFn: async () => {
      const response = await DashboardService.getSummary(role);
      return response.data;
    },
  });
};
