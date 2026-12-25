export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'TripSplit API',
    version: '1.0.0',
    description:
      'Stateless REST API for Trip Budget & UPI Expense Management. All monetary values use integer paise (1 INR = 100 paise). Authentication uses short-lived JWT Bearer tokens with zero server-side sessions.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': { get: { summary: 'Health check', security: [], responses: { 200: { description: 'Healthy' } } } },
    '/auth/register': { post: { tags: ['Auth'], summary: 'Register user account', security: [], responses: { 201: { description: 'Created' } } } },
    '/auth/login': { post: { tags: ['Auth'], summary: 'Authenticate and receive JWT', security: [], responses: { 200: { description: 'OK' } } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Get authenticated profile', responses: { 200: { description: 'OK' } } } },
    '/auth/profile': { patch: { tags: ['Auth'], summary: 'Update profile fields', responses: { 200: { description: 'OK' } } } },
    '/auth/change-password': { post: { tags: ['Auth'], summary: 'Change password', responses: { 200: { description: 'OK' } } } },
    '/dashboard': { get: { tags: ['Dashboard'], summary: 'Aggregated dashboard overview across user trips', responses: { 200: { description: 'OK' } } } },
    '/trips': {
      post: { tags: ['Trips'], summary: 'Create a new trip (creator becomes OWNER)', responses: { 201: { description: 'Created' } } },
      get: { tags: ['Trips'], summary: 'List trips for authenticated user', responses: { 200: { description: 'OK' } } },
    },
    '/trips/{tripId}': {
      get: { tags: ['Trips'], summary: 'Get trip details', responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Trips'], summary: 'Update trip (ADMIN/OWNER)', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Trips'], summary: 'Permanently delete trip (OWNER)', responses: { 200: { description: 'Deleted' } } },
    },
    '/trips/{tripId}/summary': { get: { tags: ['Trips'], summary: 'Trip summary with budget warnings and recent expenses', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/members': {
      post: { tags: ['Members'], summary: 'Add registered user to trip (ADMIN/OWNER)', responses: { 201: { description: 'Created' } } },
      get: { tags: ['Members'], summary: 'List trip members', responses: { 200: { description: 'OK' } } },
    },
    '/trips/{tripId}/members/{userId}': {
      patch: { tags: ['Members'], summary: 'Update member role (OWNER)', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Members'], summary: 'Remove member (ADMIN/OWNER)', responses: { 200: { description: 'OK' } } },
    },
    '/trips/{tripId}/budget': {
      get: { tags: ['Budgets'], summary: 'Get trip budget usage', responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Budgets'], summary: 'Update trip budget (ADMIN/OWNER)', responses: { 200: { description: 'OK' } } },
    },
    '/trips/{tripId}/budget/summary': { get: { tags: ['Budgets'], summary: 'Budget thresholds (75/90/100%)', responses: { 200: { description: 'OK' } } } },
    '/expenses': { post: { tags: ['Expenses'], summary: 'Create expense with splits (supports Idempotency-Key)', responses: { 201: { description: 'Created' } } } },
    '/trips/{tripId}/expenses': { get: { tags: ['Expenses'], summary: 'List/filter/paginate expenses for a trip', responses: { 200: { description: 'OK' } } } },
    '/expenses/{expenseId}': {
      get: { tags: ['Expenses'], summary: 'Get expense details', responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Expenses'], summary: 'Update expense and optionally re-split', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Expenses'], summary: 'Delete expense and splits atomically', responses: { 200: { description: 'OK' } } },
    },
    '/expenses/{expenseId}/receipt': { post: { tags: ['Expenses'], summary: 'Upload receipt image/PDF (max 5 MB)', responses: { 201: { description: 'Uploaded' } } } },
    '/expenses/{expenseId}/splits': { post: { tags: ['Splits'], summary: 'Replace expense splits (EQUAL/CUSTOM_AMOUNT/CUSTOM_PERCENT/INDIVIDUAL)', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/balances': { get: { tags: ['Splits'], summary: 'Calculate member balances & minimal settlement transfers', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/settlements': {
      get: { tags: ['Settlements'], summary: 'List settlement history', responses: { 200: { description: 'OK' } } },
      post: { tags: ['Settlements'], summary: 'Record USER_REPORTED repayment (supports Idempotency-Key)', responses: { 201: { description: 'Created' } } },
    },
    '/settlements/{settlementId}': {
      get: { tags: ['Settlements'], summary: 'Get settlement details', responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Settlements'], summary: 'Confirm or reject repayment (receiver or OWNER)', responses: { 200: { description: 'OK' } } },
    },
    '/trips/{tripId}/analytics': { get: { tags: ['Analytics'], summary: 'Full trip analytics bundle', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/analytics/categories': { get: { tags: ['Analytics'], summary: 'Category-wise totals', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/analytics/members': { get: { tags: ['Analytics'], summary: 'Member contribution totals', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/analytics/daily': { get: { tags: ['Analytics'], summary: 'Daily expenditure totals', responses: { 200: { description: 'OK' } } } },
    '/trips/{tripId}/export': { get: { tags: ['Analytics'], summary: 'Export trip expenses as CSV', responses: { 200: { description: 'text/csv' } } } },
  },
};
