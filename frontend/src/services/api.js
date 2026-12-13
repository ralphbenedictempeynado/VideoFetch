// Shared Axios instance. No secrets live in the frontend: all platform API keys stay on the backend.
import axios from 'axios';

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL || ''}/api`,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

const TOKEN_KEY = 'videofetch-token';

export function getToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Normalize errors into { message, status } using the backend's consistent { success, message } shape.
export function toApiError(error) {
  if (error?.response?.data?.message) {
    return { message: error.response.data.message, status: error.response.status };
  }
  if (error?.code === 'ECONNABORTED') {
    return { message: 'The request timed out. Please try again.', status: 0 };
  }
  if (error?.request) {
    return { message: 'Cannot reach the VideoFetch server.', status: 0 };
  }
  return { message: 'Something went wrong. Please try again.', status: 0 };
}

export async function getHealth() {
  // 503 still carries a JSON body describing what is down.
  const res = await api.get('/health', { validateStatus: (s) => s === 200 || s === 503 });
  return res.data;
}
