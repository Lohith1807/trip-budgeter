export const EXPENSE_CATEGORIES = [
  'Food',
  'Accommodation',
  'Transport',
  'Petrol',
  'Shopping',
  'Entertainment',
  'Activities',
  'Tickets',
  'Other',
];

export const PAYMENT_METHODS = [
  'PhonePe',
  'Google Pay',
  'Paytm',
  'Other UPI',
  'Cash',
  'Bank transfer',
  'Card',
  'Other',
];

export const SPLIT_TYPES = [
  { value: 'EQUAL', label: 'Divide' },
  { value: 'CUSTOM_AMOUNT', label: 'Amount' },
  { value: 'INDIVIDUAL', label: 'Individual' },
];

// Quiet status metadata — tiny dot + sentence-case label (no loud filled pills)
export const TRANSACTION_STATUS_META = {
  VERIFIED: { label: 'Verified', dot: '#15803d', text: 'text-pos' },
  PENDING_VERIFICATION: { label: 'Pending', dot: '#b45309', text: 'text-warn' },
  USER_REPORTED: { label: 'Reported', dot: '#737373', text: 'text-ink2' },
  REJECTED: { label: 'Rejected', dot: '#dc2626', text: 'text-neg' },
  PENDING: { label: 'Pending', dot: '#b45309', text: 'text-warn' },
  COMPLETED: { label: 'Completed', dot: '#15803d', text: 'text-pos' },
};

export const ROLE_LABEL = {
  OWNER: 'Trip Planner',
  ADMIN: 'Trip Co-Planner',
  MEMBER: 'Trip Members',
};

export const PAYMENT_LOGO = {
  PhonePe: '/logos/phonepe.webp',
  'Google Pay': '/logos/gpay.webp',
  Paytm: '/logos/paytm.webp',
  'Other UPI': '/logos/upi.webp',
};

export const PAYMENT_DOT_COLOR = {
  PhonePe: '#5f259f',
  'Google Pay': '#1a73e8',
  Paytm: '#0096c7',
  'Other UPI': '#0f766e',
  Cash: '#15803d',
  'Bank transfer': '#525252',
  Card: '#737373',
  Other: '#85858b',
};

// Restrained coastal teal lead + neutral slate steps (no rainbow bars)
export const CHART_COLORS = [
  '#0f766e',
  '#525252',
  '#737373',
  '#a1a1aa',
  '#14b8a6',
  '#d4d4d8',
  '#3f3f46',
  '#94a3b8',
  '#27272a',
];
