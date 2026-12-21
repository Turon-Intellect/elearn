import { useQuery } from "@tanstack/react-query";
import Videos from "../services/Videos.service"


export const useGetComents = (param) => {
  return useQuery({
    queryKey: ["getComents",param],
    queryFn: async () => {
      const response = await Videos.getComents(param);
      return response.data;
    }, 
    enabled: Boolean(param?.id),
    refetchInterval: import.meta.env.VITE_DEMO_MODE === "true" ? 5000 : false,
  });
};
