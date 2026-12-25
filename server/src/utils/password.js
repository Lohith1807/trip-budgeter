import crypto from 'node:crypto';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';

const pbkdf2Async = promisify(crypto.pbkdf2);
const PBKDF2_ITERATIONS = 100_000;
const KEY_LEN = 32;

/**
 * Uses native C++ PBKDF2 (via node:crypto / BoringSSL) for new passwords so
 * Cloudflare Workers stays well under the 10ms Free-tier CPU limit, while
 * still verifying existing $2a$/$2b$ bcrypt hashes transparently via bcryptjs.
 */
export async function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await pbkdf2Async(String(plain), salt, PBKDF2_ITERATIONS, KEY_LEN, 'sha256');
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(plain, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;

  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const expectedHex = parts[3];
    if (!Number.isFinite(iterations) || iterations < 10_000 || !salt || !expectedHex) {
      return false;
    }
    const derived = await pbkdf2Async(String(plain), salt, iterations, KEY_LEN, 'sha256');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  }

  return bcrypt.compare(String(plain), storedHash);
}
