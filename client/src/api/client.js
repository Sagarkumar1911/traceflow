import axios from 'axios';

export const TOKEN_KEY = 'traceflow.token';
export const UNAUTHORIZED_EVENT = 'traceflow:unauthorized';

// One axios instance for the whole app.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

// Attach the JWT to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Unwrap { success, data } so callers get `data` directly.
// A 401 on any call except login means the session is over: tell AuthContext.
api.interceptors.response.use(
  (response) => response.data.data,
  (error) => {
    const isLogin = error.config?.url?.endsWith('/auth/login');
    if (error.response?.status === 401 && !isLogin) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  },
);

/** A readable message for any failed request. */
export function errorMessage(error) {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ECONNABORTED') return 'The server took too long to answer. Try again.';
  if (error?.request && !error.response) return 'Cannot reach the server. Is the API running?';
  return error?.message || 'Something went wrong';
}

/** Field-level validation errors as { fieldName: message }. */
export function fieldErrors(error) {
  const list = error?.response?.data?.errors;
  if (!Array.isArray(list)) return {};
  return Object.fromEntries(list.filter((e) => e.field).map((e) => [e.field, e.message]));
}

export default api;
