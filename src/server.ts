
import { createApp } from './app';
import { env } from './config/env';
import pool from '../db/pool';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`[server] Running in ${env.NODE_ENV} mode`);
  console.log(`[server] Listening on http://localhost:${env.PORT}`);
  console.log(`[server] Ping: http://localhost:${env.PORT}/ping`);
});


async function shutdown(signal: string): Promise<void> {
  console.log(`\n[server] Received ${signal} — shutting down gracefully`);

  server.close(async () => {
    console.log('[server] HTTP server closed');

    try {
      await pool.end();
      console.log('[server] Database pool closed');
    } catch (err) {
      console.error('[server] Error closing database pool:', err);
    }


    console.log('[server] Shutdown complete');
    process.exit(0);
  });

  setTimeout(() => {
    console.error('[server] Graceful shutdown timed out — forcing exit');
    process.exit(1);
  }, 10_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled promise rejection:', reason);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught exception:', err.message);
  process.exit(1);
});
