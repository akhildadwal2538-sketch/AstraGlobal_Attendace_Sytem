import axios, { AxiosError } from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000, // 30 second timeout
});

// Attach JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Extract meaningful error message from response
function getErrorMessage(error: AxiosError<any>): string {
  // Server returned error response
  if (error.response) {
    const status = error.response.status;
    const data = error.response.data;

    // Handle specific error messages from backend
    if (data?.error) return data.error;
    if (data?.message) return data.message;

    // Generic status-based messages
    switch (status) {
      case 400:
        return 'Invalid request. Please check your input and try again.';
      case 401:
        return 'Your session has expired. Please log in again.';
      case 403:
        return 'You do not have permission to perform this action.';
      case 404:
        return 'The requested resource was not found.';
      case 409:
        return 'This request conflicts with existing data.';
      case 413:
        return 'File is too large. Maximum size is 10MB.';
      case 429:
        return 'Too many requests. Please slow down and try again.';
      case 500:
        return 'Server error. Please try again later or contact support.';
      case 503:
        return 'Service is temporarily unavailable. Please try again later.';
      default:
        return `Error ${status}: Something went wrong. Please try again.`;
    }
  }

  // Request was made but no response received
  if (error.request) {
    if (!navigator.onLine) {
      return 'No internet connection. Please check your network and try again.';
    }
    return 'Server is not responding. Please check your connection and try again.';
  }

  // Error in request setup
  if (error.code === 'ECONNABORTED') {
    return 'Request timed out. The server took too long to respond. Please try again.';
  }

  return error.message || 'An unexpected error occurred. Please try again.';
}

// Handle API errors
api.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    // Handle 401 - redirect to login
    if (err.response?.status === 401) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      window.location.href = '/login';
    }

    // Attach meaningful error message to error object
    const errorMessage = getErrorMessage(err);
    const enhancedError = new Error(errorMessage);

    return Promise.reject({
      ...err,
      userMessage: errorMessage,
      message: errorMessage,
    });
  }
);

export default api;

