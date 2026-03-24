import { Pool, PoolConfig } from 'pg';
import { env } from '../src/config/env';

const poolConfig: PoolConfig = {
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,

  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
};

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('[pg:pool] Unexpected error on idle client:', err.message);
});

pool.on('connect', () => {
  if (env.NODE_ENV === 'development') {
    console.debug('[pg:pool] New client connected');
  }
});

export default pool;

export async function withTransaction<T>(
  callback: (client: import('pg').PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
