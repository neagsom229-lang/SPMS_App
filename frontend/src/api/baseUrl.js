// frontend/src/api/baseUrl.js
// Single source of truth for the API base URL.
const rawUrl = import.meta.env.VITE_API_URL;

if (!rawUrl && import.meta.env.PROD) {
  throw new Error('VITE_API_URL is required in production');
}

const cleanUrl = (rawUrl || 'http://localhost:5000/api').replace(/\/+$/, '');
const absoluteUrl = cleanUrl.endsWith('/api') ? cleanUrl : `${cleanUrl}/api`;

// In Vite dev, call the same-origin /api proxy. This avoids CORS entirely and
// keeps a stale VITE_API_URL (e.g. a loopback host owned by another local
// service) from breaking local development. Production builds use the real
// absolute URL baked in at build time.
export const API_BASE_URL = import.meta.env.DEV ? '/api' : absoluteUrl;
