import { Router } from 'express';
import { validate } from '../middleware/validate';
import { loginRateLimiter } from '../middleware/rateLimit';
import { authenticate } from '../middleware/authenticate';
import {
  register,
  login,
  refreshTokens,
  logout,
  registerSchema,
  loginSchema,
} from '../controllers/auth.controller';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', loginRateLimiter, validate(loginSchema), login);
router.post('/refresh', refreshTokens);
router.post('/logout', authenticate, logout);

export default router;
