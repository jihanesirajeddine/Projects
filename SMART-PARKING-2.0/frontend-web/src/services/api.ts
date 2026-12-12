
import axios from "axios";

// ==========================================
// API CLIENT CONFIGURATION
// ==========================================

export const api = axios.create({
  timeout: 10000,

  headers: {
    "Content-Type": "application/json",
  },
});

// ==========================================
// RESPONSE INTERCEPTOR
// ==========================================

api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (error.response) {
      console.error(
        "API ERROR:",
        error.response.status,
        error.response.data
      );
    } else if (error.request) {
      console.error("API CONNECTION ERROR:", error.message);
    } else {
      console.error("API REQUEST ERROR:", error.message);
    }

    return Promise.reject(error);
  }
);
