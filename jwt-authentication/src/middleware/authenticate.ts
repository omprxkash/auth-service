import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../services/token.service';
import { isBlocked } from '../services/blocklist.service';
import { AppError } from '../services/auth.service';

declare global {
  namespace Express {
    interface Request {
      user?: {
        sub: string;
        role: string;
        jti: string;
        exp: number;
      };
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new AppError(401, 'Missing authorization header');
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    if (payload.type !== 'access') {
      throw new AppError(401, 'Invalid token type');
    }

    if (await isBlocked(payload.jti)) {
      throw new AppError(401, 'Token has been revoked');
    }

    req.user = { sub: payload.sub, role: payload.role, jti: payload.jti, exp: payload.exp };
    next();
  } catch (err) {
    next(err);
  }
}
