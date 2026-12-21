import { useQuery } from "@tanstack/react-query";
import CategoryQuizQuestionsService from "../services/CategoryQuizQuestions.service";

export const useGetCategoryQuizQuestions = (quizId) => {
  return useQuery({
    queryKey: ["getCategoryQuizQuestions", quizId],
    queryFn: async () => {
      const response =
        await CategoryQuizQuestionsService.getCategoryQuizQuestions(quizId);
      return response.data;
    },
    enabled: Boolean(quizId),
  });
};
