import { useQuery } from "@tanstack/react-query";
import Course from "../services/Course.service";

export const useGetCourses = (param) => {
  return useQuery({
    queryKey: ["getCourse",param],
    queryFn: async () => {
      const response = await Course.getCourses(param);
      return response.data;
    }, 
    enabled: !!param,
  });
};



// kursant author bo`lishi mumkin 
// aloxida role (labaratoriya uchun) tajribasi maqolasi ilmiy ishi certifikatlari 