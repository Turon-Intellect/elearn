import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
class Categories {
 

 async getAllCategories() {
  const token = JSON.parse(localStorage.getItem("token"));
    
  return axios.get(`${ensureApiBase()}/api/category_main/`, {
    headers: {
      Authorization: `Bearer ${token.access}`,
    },
  });
}

}

export default new Categories();
