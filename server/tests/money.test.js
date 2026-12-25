import { describe, expect, it } from 'vitest';
import {
  calcUsagePercent,
  formatPaiseDecimal,
  parseInrToPaise,
  splitByBpsPaise,
  splitEqualPaise,
} from '../src/utils/money.js';

describe('Integer Paise Money Engine', () => {
  it('parses decimal INR strings without floating-point drift', () => {
    expect(parseInrToPaise('19.99')).toBe(1999);
    expect(parseInrToPaise('4500')).toBe(450000);
    expect(parseInrToPaise('₹2,000.50')).toBe(200050);
    expect(parseInrToPaise('0.05')).toBe(5);
    expect(parseInrToPaise(500)).toBe(50000);
    expect(() => parseInrToPaise('10.123')).toThrow();
  });

  it('formats paise back to exact decimal string', () => {
    expect(formatPaiseDecimal(200050)).toBe('2000.50');
    expect(formatPaiseDecimal(-125)).toBe('-1.25');
    expect(formatPaiseDecimal(0)).toBe('0.00');
  });

  it('splits equally with exact conservation even on uneven amounts', () => {
    const shares = splitEqualPaise(10000, 3); // ₹100 / 3
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);

    const even = splitEqualPaise(200000, 4); // ₹2,000 / 4
    expect(even).toEqual([50000, 50000, 50000, 50000]);
  });

  it('splits by basis points using largest-remainder exact conservation', () => {
    const shares = splitByBpsPaise(10000, [3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(() => splitByBpsPaise(10000, [5000, 4000])).toThrow();
  });

  it('calculates integer usage percentage', () => {
    expect(calcUsagePercent(351000, 450000)).toBe(78);
    expect(calcUsagePercent(450000, 450000)).toBe(100);
    expect(calcUsagePercent(0, 450000)).toBe(0);
  });
});
