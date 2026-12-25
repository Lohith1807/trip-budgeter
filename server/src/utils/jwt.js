import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/**
 * Signs a short-lived stateless JWT access token.
 * No server-side refresh token store or session state is maintained.
 */
export function signAccessToken({ userId, email = '', phone = '', name }) {
  return jwt.sign(
    {
      sub: String(userId),
      email,
      phone,
      name,
      tokenType: 'access',
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: env.JWT_EXPIRES_IN,
    }
  );
}

/**
 * Independently verifies signature, expiration, issuer, audience, and token type.
 */
export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    clockTolerance: 5,
  });
  if (!payload || typeof payload !== 'object' || payload.tokenType !== 'access' || !payload.sub) {
    throw new jwt.JsonWebTokenError('Invalid access token claims');
  }
  return payload;
}
