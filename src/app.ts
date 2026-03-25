import 'express-async-errors';
import express, { Application, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { errorHandler }    from './middleware/errorHandler';
import { requestLogger }   from './middleware/requestLogger';
import { env }             from './config/env';

import apiKeysRouter from './modules/apiKeys/apiKeys.router';
import usersRouter   from './modules/users/users.router';
import auditRouter   from './modules/audit/audit.router';
import healthRouter  from './modules/health/health.router';
import metricsRouter from './modules/metrics/metrics.router';

export function createApp(): Application {
  const app = express();
  app.use(helmet());

  app.use(cors({
    origin:         env.NODE_ENV === 'production' ? false : '*',
    methods:        ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.disable('x-powered-by');

  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(requestLogger);

  app.get('/ping', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.use('/users',    usersRouter);
  app.use('/api-keys', apiKeysRouter);
  app.use('/audit',    auditRouter);

  app.use('/health',  healthRouter);
  app.use('/metrics', metricsRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code:    'NOT_FOUND',
        message: 'The requested endpoint does not exist',
      },
    });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    errorHandler(err, req, res, next);
  });

  return app;
}