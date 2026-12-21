import { useQuery } from "@tanstack/react-query";
import VideosService from "../services/Videos.service";

export const useGetVideos = (param) => {
  return useQuery({
    queryKey: ["getVideos",param],
    queryFn: async () => {
      const response = await VideosService.getVideos(param);
      return response.data;
    }, 
    enabled: !!param,
  });
};
