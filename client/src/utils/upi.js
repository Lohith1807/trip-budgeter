// Display-only decimal helper for UPI `am` query parameter (100% integer-paise safe)
function paiseToUpiAmount(paise) {
  const safe = Math.max(0, Math.trunc(paise || 0));
  const rupees = Math.floor(safe / 100);
  const rem = String(safe % 100).padStart(2, '0');
  return `${rupees}.${rem}`;
}

const ANDROID_PACKAGES = {
  PhonePe: 'com.phonepe.app',
  'Google Pay': 'com.google.android.apps.nbu.paisa.user',
  Paytm: 'net.one97.paytm',
};

/**
 * Builds an NPCI-compliant UPI deep link.
 * Uses Android `intent://` with package targeting on Android Chrome for instant launch
 * without custom-scheme resolution lag; falls back to standard schemes on iOS/other.
 */
export function buildUpiLink({ upiHandle, name, amountPaise, note = '', method = 'Other UPI' }) {
  if (!upiHandle || !upiHandle.includes('@')) return null;

  const params = new URLSearchParams({
    pa: upiHandle.trim(),
    pn: (name || 'Recipient').trim(),
    am: paiseToUpiAmount(amountPaise),
    cu: 'INR',
  });
  if (note && note.trim()) {
    params.set('tn', note.trim().slice(0, 80));
  }

  const query = params.toString();
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const pkg = ANDROID_PACKAGES[method];

  if (isAndroid && pkg) {
    return `intent://pay?${query}#Intent;scheme=upi;package=${pkg};end`;
  }
  if (method === 'PhonePe') return `phonepe://pay?${query}`;
  if (method === 'Google Pay') return `tez://upi/pay?${query}`;
  if (method === 'Paytm') return `paytmmp://pay?${query}`;
  return `upi://pay?${query}`;
}

export const UPI_APP_OPTIONS = ['PhonePe', 'Google Pay', 'Paytm', 'Other UPI'];
export const SETTLE_METHOD_OPTIONS = [
  'PhonePe',
  'Google Pay',
  'Paytm',
  'Other UPI',
  'Cash',
  'Bank transfer',
];
