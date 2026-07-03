import { Request, Response, NextFunction } from 'express';
import { RateLimiterRedis } from 'rate-limiter-flexible';
import { redis } from '../services/blocklist.service';
import { AppError } from '../services/auth.service';

const loginLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:login',
  points: 5,
  duration: 60,
});

const generalLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'rl:general',
  points: 60,
  duration: 60,
});

function makeMiddleware(limiter: RateLimiterRedis) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      await limiter.consume(req.ip ?? 'unknown');
      next();
    } catch {
      next(new AppError(429, 'Too many requests. Please try again later'));
    }
  };
}

export const loginRateLimiter = makeMiddleware(loginLimiter);
export const generalRateLimiter = makeMiddleware(generalLimiter);
