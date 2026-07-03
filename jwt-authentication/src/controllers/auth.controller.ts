import { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from '../services/auth.service';
import { verifyRefreshToken, getRefreshTokenTtlSeconds } from '../services/token.service';
import { AppError } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';

const REFRESH_COOKIE = 'refresh_token';

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

function setRefreshCookie(res: Response, token: string) {
  const maxAge = getRefreshTokenTtlSeconds() * 1000;
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge,
    path: '/',
  });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { user, tokens } = await authService.register(req.body.email, req.body.password);
  setRefreshCookie(res, tokens.refreshToken);
  res.status(201).json({ user, accessToken: tokens.accessToken });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { user, tokens } = await authService.login(req.body.email, req.body.password);
  setRefreshCookie(res, tokens.refreshToken);
  res.json({ user, accessToken: tokens.accessToken });
});

export const refreshTokens = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE];
  if (!rawRefreshToken) throw new AppError(401, 'No refresh token provided');

  const tokens = await authService.refresh(rawRefreshToken);
  setRefreshCookie(res, tokens.refreshToken);
  res.json({ accessToken: tokens.accessToken });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE];
  const user = req.user!;

  let familyId = '';
  if (rawRefreshToken) {
    try {
      const payload = verifyRefreshToken(rawRefreshToken);
      familyId = payload.familyId;
    } catch {
      // Best-effort: if refresh token is invalid, still blocklist the access token
    }
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const remainingTtl = Math.max(1, user.exp - nowSeconds);

  await authService.logout(user.jti, remainingTtl, user.sub, familyId);

  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.status(204).send();
});
