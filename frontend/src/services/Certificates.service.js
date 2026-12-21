import axios from "axios";

const API = import.meta.env.VITE_API_URL;

const getAccessToken = () => {
  try {
    return JSON.parse(localStorage.getItem("token"))?.access ?? null;
  } catch {
    return null;
  }
};

class Certificates {
  async getCertificates(params = {}) {
    const accessToken = getAccessToken();

    return axios.get(`${API}/api/certificates/`, {
      params,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async getCertificateTypes() {
    const accessToken = getAccessToken();

    return axios.get(`${API}/api/certificate-types/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async getCertificateType() {
    return this.getCertificateTypes();
  }

  async checkCourse(courseId) {
    const accessToken = getAccessToken();

    return axios.get(`${API}/api/courses/${courseId}/check-completion/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async createCertificate(payload) {
    const accessToken = getAccessToken();

    return axios.post(`${API}/api/certificates/`, payload, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async getCertificateById(certificateId) {
    const accessToken = getAccessToken();

    return axios.get(`${API}/api/certificates/${certificateId}/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async updateCertificate(certificateId, payload) {
    const accessToken = getAccessToken();

    return axios.patch(`${API}/api/certificates/${certificateId}/`, payload, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  async deleteCertificate(certificateId) {
    const accessToken = getAccessToken();

    return axios.delete(`${API}/api/certificates/${certificateId}/`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }
}

export default new Certificates();