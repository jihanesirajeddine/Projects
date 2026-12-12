
import axios from "axios";

// ==========================================
// API CONFIGURATION
// ==========================================

// Empty baseURL means requests use the Vite origin.
// Vite will forward /api and /health to FastAPI.

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "";

export const api = axios.create({
  baseURL: API_BASE_URL,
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
      console.error(
        "API CONNECTION ERROR:",
        error.message
      );
    } else {
      console.error(
        "API REQUEST ERROR:",
        error.message
      );
    }

    return Promise.reject(error);
  }
);
