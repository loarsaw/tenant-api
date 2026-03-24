/**
 * db/migrate.ts
 *
 * Runs SQL migration files in filename order.
 * Tracks applied migrations in the schema_migrations table so re-running
 * is always safe — already-applied migrations are skipped.
 *
 * Usage:
 *   npm run db:migrate           — apply all pending migrations
 *   npm run db:migrate -- --reset  — drop everything and re-run from scratch
 *                                    (DESTRUCTIVE — dev only)
 */

import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const DATABASE_URL = process.env['DATABASE_URL'];

if (!DATABASE_URL) {
  console.error('[migrate] ERROR: DATABASE_URL is not set in environment');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getMigrationFiles(): string[] {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort(); // lexicographic order — relies on the 001_, 002_, ... prefix
}

async function getAppliedMigrations(client: import('pg').PoolClient): Promise<Set<string>> {
  // schema_migrations is created by 001_create_tenants.sql.
  // On a brand-new database it won't exist yet — handle gracefully.
  try {
    const result = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename'
    );
    return new Set(result.rows.map((r) => r.filename));
  } catch {
    // Table doesn't exist yet — return empty set so migration 001 runs first
    return new Set();
  }
}

async function applyMigration(
  client: import('pg').PoolClient,
  filename: string
): Promise<void> {
  const filepath = path.join(MIGRATIONS_DIR, filename);
  const sql = fs.readFileSync(filepath, 'utf8');

  console.log(`[migrate] Applying: ${filename}`);

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING',
      [filename]
    );
    await client.query('COMMIT');
    console.log(`[migrate] ✓ Applied: ${filename}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[migrate] ✗ Failed: ${filename}`);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Reset (dev only)
// ---------------------------------------------------------------------------

async function resetDatabase(client: import('pg').PoolClient): Promise<void> {
  console.warn('[migrate] WARNING: Resetting database — all data will be lost');

  // Drop all tables in reverse dependency order by using CASCADE
  // Simpler than tracking the order manually
  await client.query(`
    DO $$ DECLARE
      r RECORD;
    BEGIN
      FOR r IN (
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
      ) LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
      END LOOP;
    END $$;
  `);

  // Drop custom types
  await client.query(`
    DO $$ DECLARE
      r RECORD;
    BEGIN
      FOR r IN (
        SELECT typname
        FROM pg_type
        WHERE typtype = 'e' AND typnamespace = 'public'::regnamespace
      ) LOOP
        EXECUTE 'DROP TYPE IF EXISTS ' || quote_ident(r.typname) || ' CASCADE';
      END LOOP;
    END $$;
  `);

  // Drop functions created by migrations
  await client.query(`
    DROP FUNCTION IF EXISTS set_updated_at() CASCADE;
    DROP FUNCTION IF EXISTS prevent_audit_modification() CASCADE;
    DROP FUNCTION IF EXISTS prevent_audit_truncate() CASCADE;
  `);

  console.log('[migrate] Database reset complete');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const isReset = process.argv.includes('--reset');
  const client = await pool.connect();

  try {
    if (isReset) {
      await resetDatabase(client);
    }

    const files = getMigrationFiles();

    if (files.length === 0) {
      console.log('[migrate] No migration files found in', MIGRATIONS_DIR);
      return;
    }

    const applied = await getAppliedMigrations(client);
    const pending = files.filter((f) => !applied.has(f));

    if (pending.length === 0) {
      console.log('[migrate] All migrations already applied — nothing to do');
      return;
    }

    console.log(`[migrate] Found ${pending.length} pending migration(s)`);

    for (const filename of pending) {
      await applyMigration(client, filename);
    }

    console.log(`[migrate] Done — ${pending.length} migration(s) applied`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
