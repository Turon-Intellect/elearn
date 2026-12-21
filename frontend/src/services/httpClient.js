import axios from "axios";
import { ensureApiBase } from "./apiBase.js";
import { installApiAuthentication } from "./apiAuthentication.js";
axios.defaults.withCredentials = true;

// All existing services use this shared axios instance, including live quizzes.
export const apiAuthentication = installApiAuthentication(axios, { getApiBase: ensureApiBase });
