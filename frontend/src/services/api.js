import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('studyai_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('studyai_token');
      localStorage.removeItem('studyai_user');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return err?.message || fallback;
};

export const authApi = {
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (data) => api.put('/auth/me', data).then((r) => r.data),
  changePassword: (data) => api.post('/auth/change-password', data).then((r) => r.data),
  requestResetOtp: (data) => api.post('/auth/forgot-password/request-otp', data).then((r) => r.data),
  verifyResetOtp: (data) => api.post('/auth/forgot-password/verify-otp', data).then((r) => r.data),
  aiStatus: () => api.get('/auth/ai-status').then((r) => r.data),
};

export const documentsApi = {
  upload: (file, onProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      })
      .then((r) => r.data);
  },
  list: () => api.get('/documents').then((r) => r.data),
  get: (id) => api.get(`/documents/${id}`).then((r) => r.data),
  remove: (id) => api.delete(`/documents/${id}`).then((r) => r.data),
};

export const summariesApi = {
  generate: (data) => api.post('/summaries/generate', data).then((r) => r.data),
  list: (documentId) =>
    api.get('/summaries', { params: documentId ? { document_id: documentId } : {} }).then((r) => r.data),
  remove: (id) => api.delete(`/summaries/${id}`).then((r) => r.data),
};

export const flashcardsApi = {
  generate: (data) => api.post('/flashcards/generate', data).then((r) => r.data),
  list: (params = {}) => api.get('/flashcards', { params }).then((r) => r.data),
  update: (id, data) => api.patch(`/flashcards/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/flashcards/${id}`).then((r) => r.data),
};

export const quizzesApi = {
  generate: (data) => api.post('/quizzes/generate', data).then((r) => r.data),
  list: () => api.get('/quizzes').then((r) => r.data),
  get: (attemptId) => api.get(`/quizzes/${attemptId}`).then((r) => r.data),
  submit: (attemptId, data) => api.post(`/quizzes/${attemptId}/submit`, data).then((r) => r.data),
};

export const plannerApi = {
  createSchedule: (data) => api.post('/planner/schedules', data).then((r) => r.data),
  listSchedules: () => api.get('/planner/schedules').then((r) => r.data),
  addTask: (scheduleId, data) => api.post(`/planner/schedules/${scheduleId}/tasks`, data).then((r) => r.data),
  updateTask: (taskId, data) => api.patch(`/planner/tasks/${taskId}`, data).then((r) => r.data),
  deleteTask: (taskId) => api.delete(`/planner/tasks/${taskId}`).then((r) => r.data),
  deleteSchedule: (scheduleId) => api.delete(`/planner/schedules/${scheduleId}`).then((r) => r.data),
};

export const analyticsApi = {
  overview: () => api.get('/analytics/overview').then((r) => r.data),
};

export const assistantApi = {
  chat: (data) => api.post('/assistant/chat', data).then((r) => r.data),
  history: (documentId) =>
    api.get('/assistant/history', { params: documentId ? { document_id: documentId } : {} }).then((r) => r.data),
  clearHistory: () => api.delete('/assistant/history').then((r) => r.data),
};

export default api;
