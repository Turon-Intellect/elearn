import { useQuery } from "@tanstack/react-query";
import CategoryQuizzesService from "../services/CategoryQuizzes.service";

export const useGetCategoryQuizzes = () => {
  return useQuery({
    queryKey: ["getCategoryQuizzes"],
    queryFn: async () => {
      const response = await CategoryQuizzesService.getCategoryQuizzes();
      return response.data;
    },
  });
};
