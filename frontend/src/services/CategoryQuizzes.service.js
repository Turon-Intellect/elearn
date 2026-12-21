import axios from "axios";

const API = import.meta.env.VITE_API_URL;

const getAuthHeaders = () => {
  const token = JSON.parse(localStorage.getItem("token"));

  return {
    Authorization: `Bearer ${token.access}`,
    "Content-Type": "application/json",
  };
};

class CategoryQuizzes {
  async getCategoryQuizzes() {
    return axios.get(`${API}/api/category-quizzes/`, {
      headers: getAuthHeaders(),
    });
  }

  async getCategoryQuizById(quizId) {
    return axios.get(`${API}/api/category-quizzes/${quizId}/`, {
      headers: getAuthHeaders(),
    });
  }

  async startCategoryQuiz(quizId) {
    return axios.get(`${API}/api/category-quizzes/${quizId}/start/`, {
      headers: getAuthHeaders(),
    });
  }

  async submitCategoryQuiz(quizId, payload) {
    return axios.post(`${API}/api/category-quizzes/${quizId}/submit/`, payload, {
      headers: getAuthHeaders(),
    });
  }
}

export default new CategoryQuizzes();
