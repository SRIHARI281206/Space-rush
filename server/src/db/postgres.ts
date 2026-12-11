import pg from 'pg';
import { runMigrations } from './migrate.js';

const { Pool } = pg;

let pool: pg.Pool | null = null;

/**
 * Initializes PostgreSQL pool if DATABASE_URL is configured and reachable.
 * Runs non-destructive migrations on startup.
 */
export async function initDatabase(): Promise<pg.Pool | null> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return null;
  }

  try {
    const candidate = new Pool({ connectionString });
    await candidate.query('SELECT 1');
    await runMigrations(candidate);
    pool = candidate;
    console.log('[DB] PostgreSQL connected and migrations verified.');
    return pool;
  } catch (err) {
    console.warn(
      '[DB] PostgreSQL unavailable, falling back to in-memory account store:',
      err instanceof Error ? err.message : err
    );
    pool = null;
    return null;
  }
}

export function getDatabasePool(): pg.Pool | null {
  return pool;
}
