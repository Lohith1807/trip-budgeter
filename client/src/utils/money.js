/**
 * Display-only integer paise <-> INR helpers.
 * All authoritative calculations happen on the server.
 */

export function formatINR(paise = 0, { showDecimals = false, signed = false } = {}) {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const formatted = rupees.toLocaleString('en-IN');
  const decimals = showDecimals || rem !== 0 ? `.${String(rem).padStart(2, '0')}` : '';
  const sign = neg ? '−' : signed && safe > 0 ? '+' : '';
  return `${sign}₹${formatted}${decimals}`;
}

export function paiseToInput(paise = 0) {
  const safe = Math.trunc(paise || 0);
  const rupees = Math.floor(safe / 100);
  const rem = String(Math.abs(safe % 100)).padStart(2, '0');
  return rem === '00' ? String(rupees) : `${rupees}.${rem}`;
}

export function parseInrInputToPaise(str) {
  const clean = String(str ?? '').trim().replace(/[₹,\s]/g, '');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!m) return null;
  return Number.parseInt(m[1], 10) * 100 + Number.parseInt((m[2] || '').padEnd(2, '0'), 10);
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `ts-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getInitials(name = '?') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}
