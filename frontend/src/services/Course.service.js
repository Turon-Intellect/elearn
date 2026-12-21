import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
class Courses {
 

 async getCourses(param) {
  const token = JSON.parse(localStorage.getItem("token"));
    
  return axios.get(`${ensureApiBase()}/api/course_main/?category=${param}`, {
    headers: {
      Authorization: `Bearer ${token.access}`,
    },
  });
}



 async getAllCourses() {
  const token = JSON.parse(localStorage.getItem("token"));
    
  return axios.get(`${ensureApiBase()}/api/course_main/`, {
    headers: {
      Authorization: `Bearer ${token.access}`,
    },
  });
}

}

export default new Courses();
