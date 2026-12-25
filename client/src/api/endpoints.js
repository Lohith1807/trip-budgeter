import { api } from './client';
import {
  fetchDeduped,
  getCachedValue,
  invalidateApiCache,
  setCachedValue,
  updateCachedByPrefix,
} from './cache';
import { makeIdempotencyKey } from '../utils/money';

const stableQueryKey = (prefix, params) =>
  params ? `${prefix}:${JSON.stringify(params)}` : prefix;

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => fetchDeduped('auth:me', () => api.get('/auth/me').then((r) => r.data.data.user)),
  updateProfile: (payload) =>
    api.patch('/auth/profile', payload).then((r) => {
      invalidateApiCache();
      return r.data.data.user;
    }),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
};

export const dashboardApi = {
  peek: () => getCachedValue('dashboard'),
  get: () => fetchDeduped('dashboard', () => api.get('/dashboard').then((r) => r.data.data)),
};

export const tripsApi = {
  peekList: (params) => getCachedValue(stableQueryKey('trips:list', params)),
  list: (params) =>
    fetchDeduped(stableQueryKey('trips:list', params), () =>
      api.get('/trips', { params }).then((r) => r.data.data.trips)
    ),
  peekGet: (tripId) => getCachedValue(`trip:${tripId}`),
  get: (tripId) =>
    fetchDeduped(`trip:${tripId}`, () => api.get(`/trips/${tripId}`).then((r) => r.data.data.trip)),
  peekSummary: (tripId) => getCachedValue(`trip:summary:${tripId}`),
  summary: (tripId) =>
    fetchDeduped(`trip:summary:${tripId}`, () =>
      api.get(`/trips/${tripId}/summary`).then((r) => r.data.data)
    ),
  create: (payload) =>
    api.post('/trips', payload).then((r) => {
      invalidateApiCache();
      return r.data.data.trip;
    }),
  update: (tripId, payload) =>
    api.patch(`/trips/${tripId}`, payload).then((r) => {
      invalidateApiCache();
      return r.data.data.trip;
    }),
  remove: (tripId) =>
    api.delete(`/trips/${tripId}`).then((r) => {
      invalidateApiCache();
      return r.data;
    }),
  complete: (tripId) =>
    api.patch(`/trips/${tripId}`, { status: 'COMPLETED' }).then((r) => {
      invalidateApiCache();
      return r.data.data.trip;
    }),
  reopen: (tripId) =>
    api.patch(`/trips/${tripId}`, { status: 'ACTIVE' }).then((r) => {
      invalidateApiCache();
      return r.data.data.trip;
    }),
  budget: (tripId) => api.get(`/trips/${tripId}/budget`).then((r) => r.data.data),
  updateBudget: (tripId, payload) =>
    api.patch(`/trips/${tripId}/budget`, payload).then((r) => {
      invalidateApiCache();
      return r.data.data;
    }),
};

export const membersApi = {
  list: (tripId) =>
    fetchDeduped(`members:bundle:${tripId}`, () =>
      api.get(`/trips/${tripId}/members`).then((r) => r.data.data)
    ).then((d) => d.members),
  peekBundle: (tripId) => getCachedValue(`members:bundle:${tripId}`),
  listBundle: (tripId) =>
    fetchDeduped(`members:bundle:${tripId}`, () =>
      api.get(`/trips/${tripId}/members`).then((r) => r.data.data)
    ),
  contacts: (tripId) =>
    fetchDeduped(`members:contacts:${tripId}`, () =>
      api.get(`/trips/${tripId}/members/contacts`).then((r) => r.data.data.contacts)
    ),
  overview: (tripId, userId) =>
    api.get(`/trips/${tripId}/members/${userId}/overview`).then((r) => r.data.data),
  add: (tripId, payload) =>
    api.post(`/trips/${tripId}/members`, payload).then((r) => {
      invalidateApiCache();
      return r.data.data.member;
    }),
  update: (tripId, userId, payload) =>
    api.patch(`/trips/${tripId}/members/${userId}`, payload).then((r) => {
      invalidateApiCache();
      return r.data.data.member;
    }),
  updateRole: (tripId, userId, role) =>
    api.patch(`/trips/${tripId}/members/${userId}`, { role }).then((r) => {
      invalidateApiCache();
      return r.data.data.member;
    }),
  remove: (tripId, userId) =>
    api.delete(`/trips/${tripId}/members/${userId}`).then((r) => {
      invalidateApiCache();
      return r.data;
    }),
};

export const expensesApi = {
  peekList: (tripId, params) => getCachedValue(stableQueryKey(`expenses:${tripId}`, params)),
  list: (tripId, params) =>
    fetchDeduped(stableQueryKey(`expenses:${tripId}`, params), () =>
      api.get(`/trips/${tripId}/expenses`, { params }).then((r) => r.data)
    ),
  get: (expenseId) =>
    fetchDeduped(`expense:${expenseId}`, () =>
      api.get(`/expenses/${expenseId}`).then((r) => r.data.data.expense)
    ),
  create: (payload, idempotencyKey = makeIdempotencyKey()) =>
    api
      .post('/expenses', payload, { headers: { 'Idempotency-Key': idempotencyKey } })
      .then((r) => {
        invalidateApiCache();
        return r.data.data.expense;
      }),
  update: (expenseId, payload) =>
    api.patch(`/expenses/${expenseId}`, payload).then((r) => {
      const updated = r.data.data.expense;
      const prevCached = getCachedValue(`expense:${expenseId}`);
      let wasRejected = prevCached?.status === 'REJECTED';
      setCachedValue(`expense:${expenseId}`, updated);
      updateCachedByPrefix(`expenses:${updated.tripId}`, (res) => ({
        ...res,
        data: {
          ...res.data,
          expenses: (res.data?.expenses || []).map((row) => {
            if (row.id === expenseId && row.status === 'REJECTED') wasRejected = true;
            return row.id === expenseId ? updated : row;
          }),
        },
      }));
      updateCachedByPrefix(`trip:summary:${updated.tripId}`, (sum) => ({
        ...sum,
        recentExpenses: (sum.recentExpenses || []).map((row) => {
          if (row.id === expenseId && row.status === 'REJECTED') wasRejected = true;
          return row.id === expenseId
            ? {
                ...row,
                title: updated.title,
                amountPaise: updated.amountPaise,
                category: updated.category,
                paymentMethod: updated.paymentMethod,
                upiTransactionId: updated.upiTransactionId,
                status: updated.status,
                splitType: updated.splitType,
                expenseDate: updated.expenseDate,
              }
            : row;
        }),
      }));
      updateCachedByPrefix('dashboard', (dash) => ({
        ...dash,
        recentTransactions: (dash.recentTransactions || []).map((tx) =>
          tx.id === expenseId
            ? {
                ...tx,
                title: updated.title,
                amountPaise: updated.amountPaise,
                paymentMethod: updated.paymentMethod,
                status: updated.status,
              }
            : tx
        ),
      }));
      const keys = Object.keys(payload || {});
      const isSimpleStatus =
        keys.length === 1 && keys[0] === 'status' && !wasRejected && payload.status !== 'REJECTED';
      if (!isSimpleStatus) {
        invalidateApiCache(`trip:summary:${updated.tripId}`);
        invalidateApiCache(`analytics:${updated.tripId}`);
        invalidateApiCache(`members:bundle:${updated.tripId}`);
        invalidateApiCache('trips:');
        invalidateApiCache('dashboard');
      }
      return updated;
    }),
  remove: (expenseId) =>
    api.delete(`/expenses/${expenseId}`).then((r) => {
      invalidateApiCache();
      return r.data;
    }),
  uploadReceipt: (expenseId, file) => {
    const form = new FormData();
    form.append('receipt', file);
    return api
      .post(`/expenses/${expenseId}/receipt`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => {
        invalidateApiCache();
        return r.data.data.receipt;
      });
  },
  updateSplits: (expenseId, payload) =>
    api.post(`/expenses/${expenseId}/splits`, payload).then((r) => {
      invalidateApiCache();
      return r.data.data;
    }),
  previewSplit: (payload) =>
    api.post('/expenses/preview-split', payload).then((r) => r.data.data),
};

export const settlementsApi = {
  list: (tripId, params) =>
    api.get(`/trips/${tripId}/settlements`, { params }).then((r) => r.data.data.settlements),
  peekBundle: (tripId, params) => getCachedValue(stableQueryKey(`settlements:${tripId}`, params)),
  bundle: (tripId, params) =>
    fetchDeduped(stableQueryKey(`settlements:${tripId}`, params), () =>
      api.get(`/trips/${tripId}/settlements`, { params }).then((r) => r.data.data)
    ),
  create: (tripId, payload, idempotencyKey = makeIdempotencyKey()) =>
    api
      .post(`/trips/${tripId}/settlements`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .then((r) => {
        invalidateApiCache();
        return r.data.data.settlement;
      }),
  updateStatus: (settlementId, actionOrPayload, notes) => {
    const body =
      typeof actionOrPayload === 'string'
        ? { action: actionOrPayload, notes }
        : actionOrPayload;
    return api.patch(`/settlements/${settlementId}`, body).then((r) => {
      invalidateApiCache();
      return r.data.data.settlement;
    });
  },
};

export const analyticsApi = {
  peek: (tripId) => getCachedValue(`analytics:${tripId}`),
  get: (tripId) =>
    fetchDeduped(`analytics:${tripId}`, () =>
      api.get(`/trips/${tripId}/analytics`).then((r) => r.data.data)
    ),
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
