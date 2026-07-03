import { Request, Response, NextFunction } from 'express';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { AppError } from '../services/auth.service';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.name, message: err.message });
  }

  if (err instanceof TokenExpiredError) {
    return res.status(401).json({ error: 'TokenExpiredError', message: 'Token has expired' });
  }

  if (err instanceof JsonWebTokenError) {
    return res.status(401).json({ error: 'JsonWebTokenError', message: 'Invalid token' });
  }

  console.error(err);
  return res.status(500).json({ error: 'InternalServerError', message: 'Something went wrong' });
}
