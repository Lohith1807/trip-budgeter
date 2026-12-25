import axios from 'axios';
import { invalidateApiCache } from './cache';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const TOKEN_KEY = 'tripsplit_jwt';

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      invalidateApiCache();
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(err);
  }
);

export function getApiError(err, fallback = 'Something went wrong. Please try again.') {
  const data = err?.response?.data;
  if (data?.details) {
    const first = Object.values(data.details).flat()[0];
    if (first) return `${data.message}: ${first}`;
  }
  return data?.message || err?.message || fallback;
}
