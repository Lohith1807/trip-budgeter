/**
 * STRICT INTEGER PAISE MONEY ENGINE
 * All persisted monetary values and calculations use safe JS integers representing paise (1 INR = 100 paise).
 * Zero floating-point arithmetic is permitted inside financial calculations.
 */

export function assertSafePaise(value, label = 'amountPaise') {
  if (typeof value !== 'number' || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new TypeError(`${label} must be a safe integer in paise`);
  }
  return value;
}

/**
 * Parses a decimal INR string or number (e.g. "1250.50", "4500", 500) into exact integer paise
 * using string manipulation rather than float multiplication (avoids 19.99 * 100 === 1998.9999999999998).
 */
export function parseInrToPaise(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new TypeError('Invalid monetary amount');
    input = input.toString();
  }
  if (typeof input !== 'string') throw new TypeError('Amount must be a string or number');

  const trimmed = input.trim().replace(/[₹,\s]/g, '');
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new TypeError(`Invalid INR amount "${input}". Use up to 2 decimal places.`);
  }
  const sign = match[1] ? -1 : 1;
  const rupees = Number.parseInt(match[2], 10);
  const paiseStr = (match[3] || '').padEnd(2, '0');
  const paise = Number.parseInt(paiseStr, 10);
  const total = sign * (rupees * 100 + paise);
  if (!Number.isSafeInteger(total)) {
    throw new TypeError('Monetary amount exceeds safe integer range');
  }
  return total;
}

/** Formats integer paise into plain decimal string (e.g. 200050 -> "2000.50"). */
export function formatPaiseDecimal(paise) {
  assertSafePaise(paise);
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${sign}${rupees}.${rem}`;
}

/**
 * Splits `totalPaise` evenly across `count` participants.
 * Remainder paise (0..count-1) are deterministically assigned 1 paisa each to the first `remainder` slots
 * so the sum of returned shares ALWAYS equals `totalPaise` exactly.
 */
export function splitEqualPaise(totalPaise, count) {
  assertSafePaise(totalPaise, 'totalPaise');
  if (totalPaise < 0) throw new RangeError('totalPaise cannot be negative');
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError('Participant count must be a positive integer');
  }
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

/**
 * Splits `totalPaise` by basis points (100.00% === 10000 bps) using largest-remainder allocation.
 * Guarantees exact conservation: sum(shares) === totalPaise.
 */
export function splitByBpsPaise(totalPaise, bpsList) {
  assertSafePaise(totalPaise, 'totalPaise');
  if (totalPaise < 0) throw new RangeError('totalPaise cannot be negative');
  const sumBps = bpsList.reduce((acc, b) => acc + b, 0);
  if (sumBps !== 10000) {
    throw new RangeError(`Percentages must sum to exactly 100.00% (got ${(sumBps / 100).toFixed(2)}%)`);
  }
  // Use BigInt intermediate products to prevent any precision loss
  const totalBig = BigInt(totalPaise);
  const raw = bpsList.map((bps, idx) => {
    const num = totalBig * BigInt(bps);
    const floor = Number(num / 10000n);
    const rem = Number(num % 10000n);
    return { idx, floor, rem };
  });
  let leftover = totalPaise - raw.reduce((acc, r) => acc + r.floor, 0);
  const byRem = [...raw].sort((a, b) => (b.rem - a.rem) || (a.idx - b.idx));
  for (let i = 0; i < leftover; i++) {
    byRem[i].floor += 1;
  }
  return raw.map((r) => r.floor);
}

/** Converts integer percentage string (e.g. "25", "33.33") to basis points (2500, 3333). */
export function parsePercentToBps(input) {
  const str = String(input).trim().replace(/%/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(str);
  if (!match) throw new TypeError(`Invalid percentage "${input}"`);
  const whole = Number.parseInt(match[1], 10);
  const frac = Number.parseInt((match[2] || '').padEnd(2, '0'), 10);
  return whole * 100 + frac;
}

/** Integer-only percentage used (floored to whole percent, e.g. 78). */
export function calcUsagePercent(spentPaise, budgetPaise) {
  assertSafePaise(spentPaise, 'spentPaise');
  assertSafePaise(budgetPaise, 'budgetPaise');
  if (budgetPaise <= 0) return spentPaise > 0 ? 100 : 0;
  return Number((BigInt(spentPaise) * 100n) / BigInt(budgetPaise));
}
