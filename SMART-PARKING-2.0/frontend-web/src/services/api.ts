import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL?.trim() || "",
  withCredentials: true,
  timeout: 10000,
  headers: { "X-Parking-Client": "web" },
});

api.interceptors.response.use(r=>r, error=>{
  if (error.response?.status===401 && !error.config?.url?.startsWith("/api/v1/auth/login")) {
    window.dispatchEvent(new Event("parking-signout"));
  }
  return Promise.reject(error);
});

export function message(error:unknown) {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : "Please try again.";
  const detail=error.response?.data?.detail;
  if (typeof detail==="string") return detail;
  if (Array.isArray(detail)) return detail.map(item=>item.msg).join(" · ");
  return "Unable to reach the server. Check the backend and migration 006.";
}
