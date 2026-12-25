/**
 * Normalizes phone numbers into a consistent E.164-like representation
 * so 9876543210, +91 98765 43210, 09876543210, and 919876543210 all match.
 * Returns null if the input is not a valid 8-15 digit phone number.
 */
export function normalizePhone(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // 10-digit Indian mobile number -> +91XXXXXXXXXX
  if (!hasPlus && digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  // 0-prefixed 11-digit Indian mobile -> +91XXXXXXXXXX
  if (!hasPlus && digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  // 91-prefixed 12-digit Indian mobile -> +91XXXXXXXXXX
  if (!hasPlus && digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }

  // Generic 10-digit fallback or international 8-15 digit number
  if (digits.length === 10 && !hasPlus) {
    return `+91${digits}`;
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export function isEmailLike(value) {
  return String(value || '').includes('@');
}
