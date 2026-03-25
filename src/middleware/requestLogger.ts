import { Request, Response, NextFunction } from 'express';
import { recordResponseTime } from '../utils/responseTime';
import { env } from '../config/env';

export function requestLogger(
  req:  Request,
  res:  Response,
  next: NextFunction
): void {
  const startedAt = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;

    recordResponseTime(durationMs);

    if (env.NODE_ENV === 'development') {
      const color = res.statusCode >= 500
        ? '\x1b[31m'   // red
        : res.statusCode >= 400
          ? '\x1b[33m' // yellow
          : '\x1b[32m'; // green
      const reset = '\x1b[0m';

      console.log(
        `${color}${req.method} ${req.path} → ${res.statusCode}${reset} (${durationMs}ms)`
      );
    }
  });

  next();
}
