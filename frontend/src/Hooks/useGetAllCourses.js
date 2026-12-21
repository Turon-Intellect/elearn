import { useQuery } from "@tanstack/react-query";
import Course from "../services/Course.service";

export const useGetAllCourses = (enabled = true) => {
  return useQuery({
    queryKey: ["getAllCourse"],
    queryFn: async () => {
      const response = await Course.getAllCourses();
      return response.data;
    },
    enabled,
  });
};

// Backward compatibility for old imports
export const useGetCourses = useGetAllCourses;
