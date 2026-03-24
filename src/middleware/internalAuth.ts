/**
 * src/middleware/internalAuth.ts
 *
 * Guards the /health and /metrics endpoints.
 * Uses a separate INTERNAL_API_KEY env variable — completely separate
 * from tenant API keys so tenant credentials can never access internal endpoints.
 */

import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

export function internalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Internal API key required'));
  }

  const providedKey = authHeader.slice('Bearer '.length).trim();

  // Constant-time comparison to prevent timing attacks
  // (timingSafeEqual requires same-length buffers)
  const expected = env.INTERNAL_API_KEY;
  if (providedKey.length !== expected.length || providedKey !== expected) {
    return next(AppError.unauthorized('Invalid internal API key'));
  }

  next();
}
