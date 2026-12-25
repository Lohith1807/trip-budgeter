import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { verifyTurnstile } from '../../middleware/turnstile.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { registerSchema, loginSchema, updateProfileSchema, changePasswordSchema } from './auth.validation.js';
import * as authService from './auth.service.js';

const router = Router();

router.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const data = await authService.registerUser(req.body);
    sendSuccess(res, data, { status: 201, message: 'Account created successfully' });
  })
);

router.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  verifyTurnstile('login'),
  asyncHandler(async (req, res) => {
    const data = await authService.loginUser(req.body);
    sendSuccess(res, data, { message: 'Signed in successfully' });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await authService.getMe(req.user.id);
    sendSuccess(res, { user });
  })
);

router.patch(
  '/profile',
  authenticate,
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const user = await authService.updateProfile(req.user.id, req.body);
    sendSuccess(res, { user }, { message: 'Profile updated' });
  })
);

router.post(
  '/change-password',
  authenticate,
  authLimiter,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const data = await authService.changePassword(req.user.id, req.body);
    sendSuccess(res, data, {
      message: 'Password updated. Existing JWTs remain valid until expiry under stateless auth.',
    });
  })
);

export default router;
