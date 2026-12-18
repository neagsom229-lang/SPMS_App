// frontend/src/api/client.js
import axios from 'axios';
import { API_BASE_URL } from './baseUrl';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  },
  timeout: 60000,
  withCredentials: true
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}');
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    if (tenant.id && !tenant.isSuperAdmin) {
      config.headers['x-tenant-id'] = tenant.id;
      config.headers['x-tenant-subdomain'] = tenant.subdomain;
    }
    
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Console logs and Sentry breadcrumbs can capture the whole error object.
    // Drop credentials and request bodies so a password or JWT never leaves
    // the browser through a log.
    if (error.config) {
      if (error.config.headers) {
        delete error.config.headers.Authorization;
        delete error.config.headers.authorization;
        delete error.config.headers['x-tenant-id'];
        delete error.config.headers['x-tenant-subdomain'];
      }
      delete error.config.data;
    }
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const currentPath = window.location.pathname;

    if (status === 401) {
      const isLoginRequest = requestUrl.includes('/auth/login');
      const isPublicRoute = ['/', '/login', '/register', '/pricing', '/landing'].includes(currentPath);
      
      if (!isLoginRequest && !isPublicRoute) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('tenant');
        window.location.href = '/login';
      }
    }

    if (status === 403 && error.response?.data?.error === 'PASSWORD_CHANGE_REQUIRED') {
      if (currentPath !== '/change-password' && currentPath !== '/profile') {
        window.location.href = '/change-password';
      }
    }
    
    return Promise.reject(error);
  }
);

export const getErrorMessage = (err) => {
  return err.response?.data?.error || err.response?.data?.message || err.message || 'An unexpected error occurred';
};

export default apiClient;
