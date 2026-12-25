export const TRIP_ROLES = Object.freeze({
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
});

export const TRIP_STATUSES = Object.freeze({
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
});

export const EXPENSE_CATEGORIES = Object.freeze([
  'Food',
  'Accommodation',
  'Transport',
  'Petrol',
  'Shopping',
  'Entertainment',
  'Activities',
  'Tickets',
  'Other',
]);

export const PAYMENT_METHODS = Object.freeze([
  'PhonePe',
  'Google Pay',
  'Paytm',
  'Other UPI',
  'Cash',
  'Bank transfer',
  'Card',
  'Other',
]);

export const UPI_METHODS = Object.freeze(['PhonePe', 'Google Pay', 'Paytm', 'Other UPI']);

export const TRANSACTION_STATUSES = Object.freeze([
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
]);

export const SPLIT_TYPES = Object.freeze(['EQUAL', 'CUSTOM_AMOUNT', 'CUSTOM_PERCENT', 'INDIVIDUAL']);

export const SETTLEMENT_STATUSES = Object.freeze([
  'PENDING',
  'USER_REPORTED',
  'COMPLETED',
  'REJECTED',
]);

export const BUDGET_THRESHOLDS = Object.freeze([75, 90, 100]);

export const SUPPORTED_CURRENCIES = Object.freeze(['INR']);

export const ROLE_RANK = Object.freeze({
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
});
