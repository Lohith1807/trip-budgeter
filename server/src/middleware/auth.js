import mongoose from 'mongoose';
import { verifyAccessToken } from '../utils/jwt.js';
import { Errors } from '../utils/response.js';
import { User } from '../modules/users/user.model.js';

/**
 * Strictly stateless JWT Bearer authentication middleware.
 * Independently verifies signature, expiration, issuer, audience, and current user record
 * on EVERY protected HTTP request — zero Express sessions or in-memory state.
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(Errors.unauthorized('Missing or malformed Bearer Authorization header'));
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(Errors.unauthorized('Empty Bearer token'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return next(Errors.unauthorized('Access token expired. Please sign in again.'));
      }
      return next(Errors.unauthorized('Invalid access token'));
    }

    if (!mongoose.Types.ObjectId.isValid(payload.sub)) {
      return next(Errors.unauthorized('Invalid user identifier in token'));
    }

    const user = await User.findById(payload.sub)
      .select('_id name email phone defaultCurrency upiHandle createdAt updatedAt')
      .lean();
    if (!user) {
      return next(Errors.unauthorized('User account no longer exists'));
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email || '',
      phone: user.phone || '',
      defaultCurrency: user.defaultCurrency,
      upiHandle: user.upiHandle || '',
    };
    return next();
  } catch (err) {
    return next(err);
  }
}
