import { api } from './client';
import { makeIdempotencyKey } from '../utils/money';

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data.user),
  updateProfile: (payload) => api.patch('/auth/profile', payload).then((r) => r.data.data.user),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
};

export const dashboardApi = {
  get: () => api.get('/dashboard').then((r) => r.data.data),
};

export const tripsApi = {
  list: (params) => api.get('/trips', { params }).then((r) => r.data.data.trips),
  get: (tripId) => api.get(`/trips/${tripId}`).then((r) => r.data.data.trip),
  summary: (tripId) => api.get(`/trips/${tripId}/summary`).then((r) => r.data.data),
  create: (payload) => api.post('/trips', payload).then((r) => r.data.data.trip),
  update: (tripId, payload) => api.patch(`/trips/${tripId}`, payload).then((r) => r.data.data.trip),
  remove: (tripId) => api.delete(`/trips/${tripId}`).then((r) => r.data),
  complete: (tripId) => api.patch(`/trips/${tripId}`, { status: 'COMPLETED' }).then((r) => r.data.data.trip),
  reopen: (tripId) => api.patch(`/trips/${tripId}`, { status: 'ACTIVE' }).then((r) => r.data.data.trip),
  budget: (tripId) => api.get(`/trips/${tripId}/budget`).then((r) => r.data.data),
  updateBudget: (tripId, payload) => api.patch(`/trips/${tripId}/budget`, payload).then((r) => r.data.data),
};

export const membersApi = {
  list: (tripId) => api.get(`/trips/${tripId}/members`).then((r) => r.data.data.members),
  listBundle: (tripId) => api.get(`/trips/${tripId}/members`).then((r) => r.data.data),
  contacts: (tripId) => api.get(`/trips/${tripId}/members/contacts`).then((r) => r.data.data.contacts),
  overview: (tripId, userId) =>
    api.get(`/trips/${tripId}/members/${userId}/overview`).then((r) => r.data.data),
  add: (tripId, payload) => api.post(`/trips/${tripId}/members`, payload).then((r) => r.data.data.member),
  update: (tripId, userId, payload) =>
    api.patch(`/trips/${tripId}/members/${userId}`, payload).then((r) => r.data.data.member),
  updateRole: (tripId, userId, role) =>
    api.patch(`/trips/${tripId}/members/${userId}`, { role }).then((r) => r.data.data.member),
  remove: (tripId, userId) => api.delete(`/trips/${tripId}/members/${userId}`).then((r) => r.data),
};

export const expensesApi = {
  list: (tripId, params) => api.get(`/trips/${tripId}/expenses`, { params }).then((r) => r.data),
  get: (expenseId) => api.get(`/expenses/${expenseId}`).then((r) => r.data.data.expense),
  create: (payload, idempotencyKey = makeIdempotencyKey()) =>
    api
      .post('/expenses', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
      .then((r) => r.data.data.expense),
  update: (expenseId, payload) =>
    api.patch(`/expenses/${expenseId}`, payload).then((r) => r.data.data.expense),
  remove: (expenseId) => api.delete(`/expenses/${expenseId}`).then((r) => r.data),
  uploadReceipt: (expenseId, file) => {
    const form = new FormData();
    form.append('receipt', file);
    return api
      .post(`/expenses/${expenseId}/receipt`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.data.receipt);
  },
  updateSplits: (expenseId, payload) =>
    api.post(`/expenses/${expenseId}/splits`, payload).then((r) => r.data.data),
  previewSplit: (payload) =>
    api.post('/expenses/preview-split', payload).then((r) => r.data.data),
};

export const settlementsApi = {
  list: (tripId, params) =>
    api.get(`/trips/${tripId}/settlements`, { params }).then((r) => r.data.data.settlements),
  bundle: (tripId, params) =>
    api.get(`/trips/${tripId}/settlements`, { params }).then((r) => r.data.data),
  create: (tripId, payload, idempotencyKey = makeIdempotencyKey()) =>
    api
      .post(`/trips/${tripId}/settlements`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .then((r) => r.data.data.settlement),
  updateStatus: (settlementId, actionOrPayload, notes) => {
    const body =
      typeof actionOrPayload === 'string'
        ? { action: actionOrPayload, notes }
        : actionOrPayload;
    return api.patch(`/settlements/${settlementId}`, body).then((r) => r.data.data.settlement);
  },
};

export const analyticsApi = {
  get: (tripId) => api.get(`/trips/${tripId}/analytics`).then((r) => r.data.data),
  exportCsv: async (tripId, tripName = 'trip') => {
    const res = await api.get(`/trips/${tripId}/export`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
