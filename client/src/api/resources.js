// One small function per API endpoint, grouped by resource.
import api from './client';

export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  me: () => api.get('/auth/me'),
};

export const usersApi = {
  list: () => api.get('/users'),
  create: (body) => api.post('/users', body),
  update: (id, body) => api.patch(`/users/${id}`, body),
};

export const itemsApi = {
  list: (params) => api.get('/items', { params }),
  create: (body) => api.post('/items', body),
  update: (id, body) => api.patch(`/items/${id}`, body),
};

export const recipesApi = {
  list: () => api.get('/recipes'),
  create: (body) => api.post('/recipes', body),
  update: (id, body) => api.put(`/recipes/${id}`, body),
};

export const lotsApi = {
  list: (params) => api.get('/lots', { params }),
  receive: (body) => api.post('/lots/receive', body),
  getByCode: (lotCode) => api.get(`/lots/code/${encodeURIComponent(lotCode)}`),
  qr: (id) => api.get(`/lots/${id}/qr`),
  block: (id, reason) => api.patch(`/lots/${id}/block`, { reason }),
  unblock: (id, reason) => api.patch(`/lots/${id}/unblock`, { reason }),
};

export const productionApi = {
  preview: (body) => api.post('/production/preview', body),
  produce: (body) => api.post('/production', body),
};

export const traceApi = {
  backward: (lotCode) => api.get(`/trace/${encodeURIComponent(lotCode)}/backward`),
  forward: (lotCode) => api.get(`/trace/${encodeURIComponent(lotCode)}/forward`),
};

export const reportsApi = {
  dashboard: () => api.get('/dashboard/summary'),
  reconciliation: () => api.get('/reconciliation'),
};
