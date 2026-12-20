import axios from 'axios';

const getBaseUrl = () => {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) {
    const clean = configured.replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }
  return '/api';
};

export const getAssetUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/uploads/')) {
    const configured = import.meta.env.VITE_API_URL?.trim();
    if (configured) {
      const origin = configured.replace(/\/+$/, '').replace(/\/api$/, '');
      return `${origin}${url}`;
    }
    return url;
  }
  return url;
};

const api = axios.create({
  baseURL: getBaseUrl(),
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Intercept requests: attach JWT and let browser set multipart boundary for FormData
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('chem_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Intercept responses for misconfigured HTML/405 static fallbacks and auth errors
api.interceptors.response.use(
  (response) => {
    const contentType = response.headers?.['content-type'] || '';
    if (contentType.includes('text/html') && typeof response.data === 'string' && /<!doctype html>/i.test(response.data)) {
      const err = new Error('Backend API is unreachable (received HTML instead of JSON). Ensure Vercel Root Directory is set to repository root (.) so /api/* routes to serverless functions, or configure VITE_API_URL.');
      err.response = {
        status: 502,
        data: { success: false, message: err.message }
      };
      return Promise.reject(err);
    }
    return response;
  },
  (error) => {
    if (error.code === 'ECONNABORTED') {
      error.message = 'Request timed out while waiting for the server. Please try again.';
    }
    if (error.response && error.response.status === 405 && !error.response.data?.message) {
      const msg = 'Backend API returned 405 Method Not Allowed (static hosting fallback). Verify Vercel Root Directory is set to repository root (.) and root vercel.json is active.';
      error.message = msg;
      error.response.data = { success: false, message: msg };
    }
    if (error.response && error.response.status === 401) {
      const requestUrl = error.config?.url || '';
      const isAuthAttempt = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');
      const isAuthPage = typeof window !== 'undefined' && (window.location.pathname === '/login' || window.location.pathname === '/register');

      // Only redirect on session token expiration, never on wrong password during login
      if (!isAuthAttempt && !isAuthPage && localStorage.getItem('chem_token')) {
        localStorage.removeItem('chem_token');
        localStorage.removeItem('chem_user');
        window.location.href = '/login?expired=true';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
