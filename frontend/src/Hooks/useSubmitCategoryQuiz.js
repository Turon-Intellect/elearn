import { useMutation } from "@tanstack/react-query";
import CategoryQuizzesService from "../services/CategoryQuizzes.service";

export const useSubmitCategoryQuiz = () => {
  return useMutation({
    mutationFn: async ({ quizId, payload }) => {
      const response = await CategoryQuizzesService.submitCategoryQuiz(
        quizId,
        payload
      );
      return response.data;
    },
  });
};
