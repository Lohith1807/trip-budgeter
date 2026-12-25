export function normalizePhone(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (!hasPlus && digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (!hasPlus && digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  if (!hasPlus && digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (!hasPlus && digits.length === 10) return `+91${digits}`;
  if (digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function formatPhone(phone) {
  if (!phone) return '';
  if (/^\+91\d{10}$/.test(phone)) {
    return `+91 ${phone.slice(3, 8)} ${phone.slice(8)}`;
  }
  return phone;
}

export function formatContactLine(person) {
  if (!person) return '';
  const parts = [];
  if (person.phone) parts.push(formatPhone(person.phone));
  if (person.email) parts.push(person.email);
  return parts.join(' · ');
}

/**
 * Lightweight vCard (.vcf) parser so users can pick contacts exported from iOS/Android/Desktop
 * even when browser navigator.contacts requires HTTPS.
 */
export function parseVCard(vcfText) {
  if (!vcfText) return [];
  const cards = String(vcfText).split(/BEGIN:VCARD/i).slice(1);
  const results = [];

  for (const card of cards) {
    const endIdx = card.search(/END:VCARD/i);
    const body = (endIdx >= 0 ? card.slice(0, endIdx) : card).replace(/\r\n[ \t]/g, '');
    const lines = body.split(/\r?\n/);

    let name = '';
    const phones = [];
    const emails = [];

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx < 0) continue;
      const key = line.slice(0, colonIdx).toUpperCase();
      const val = line.slice(colonIdx + 1).trim();
      if (!val) continue;

      if (key === 'FN' || key.startsWith('FN;')) {
        name = val;
      } else if (!name && (key === 'N' || key.startsWith('N;'))) {
        const parts = val.split(';').filter(Boolean);
        if (parts.length > 0) name = parts.reverse().join(' ').trim();
      } else if (key === 'TEL' || key.startsWith('TEL;')) {
        const norm = normalizePhone(val);
        if (norm && !phones.includes(norm)) phones.push(norm);
      } else if (key === 'EMAIL' || key.startsWith('EMAIL;')) {
        const em = val.toLowerCase();
        if (em.includes('@') && !emails.includes(em)) emails.push(em);
      }
    }

    if (phones.length > 0 || emails.length > 0) {
      results.push({
        name: name || formatPhone(phones[0]) || emails[0],
        phone: phones[0] || '',
        email: emails[0] || '',
      });
    }
  }

  return results;
}
