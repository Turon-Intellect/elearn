import { apiAuthentication } from "../../services/httpClient.js";

const Refresh = async () => {
  return apiAuthentication.refreshAccessToken();
};

export default Refresh;
