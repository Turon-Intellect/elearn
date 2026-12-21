import axios from "axios";

const API = import.meta.env.VITE_API_URL;

class CategoryQuizQuestions {
  async getCategoryQuizQuestions(quizId) {
    const token = JSON.parse(localStorage.getItem("token"));

    return axios.get(`${API}/api/category-quiz-questions/?quiz=${quizId}`, {
      headers: {
        Authorization: `Bearer ${token.access}`,
      },
    });
  }
}

export default new CategoryQuizQuestions();
