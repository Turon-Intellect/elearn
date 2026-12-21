import { useMutation } from "@tanstack/react-query";
import CategoryQuizzesService from "../services/CategoryQuizzes.service";

export const useStartCategoryQuiz = () => {
  return useMutation({
    mutationFn: async (quizId) => {
      const response = await CategoryQuizzesService.startCategoryQuiz(quizId);
      return response.data;
    },
  });
};
