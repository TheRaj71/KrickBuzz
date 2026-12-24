import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../env.js';
import { hashPassword } from '../auth/password.js';
import { createInitialMatchState } from '../cricket/rosters.js';
import { seedAdditionalMatches } from './seedMatches.js';

const { Pool } = pg;

const shouldUseSsl =
  env.DATABASE_URL.includes('sslmode=require') ||
  env.DATABASE_URL.includes('neon.tech') ||
  (env.NODE_ENV === 'production' && !env.DATABASE_URL.includes('localhost') && !env.DATABASE_URL.includes('@postgres'));

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: shouldUseSsl ? { rejectUnauthorized: false } : undefined,
});

export async function runMigrationsAndSeed(): Promise<void> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.join(__dirname, 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Advisory lock prevents concurrent migrations across 2 instances booting simultaneously (G1)
    await client.query('SELECT pg_advisory_xact_lock(77202612)');
    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query(sql);
    }

    // Seed admin user idempotently
    if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      const adminHash = await hashPassword(env.ADMIN_PASSWORD);
      await client.query(
        `INSERT INTO users (email, name, password_hash, role)
         VALUES ($1, $2, $3, 'admin')
         ON CONFLICT (email) DO UPDATE
           SET role = 'admin',
               name = EXCLUDED.name,
               password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash)`,
        [env.ADMIN_EMAIL.trim().toLowerCase(), env.ADMIN_NAME, adminHash],
      );
    }

    // Seed always-live 'demo' match idempotently
    const initialState = createInitialMatchState('India Legends', 'Australia Legends');
    await client.query(
      `INSERT INTO matches (
         id, title, team_a, team_b, overs_limit, status, cycle, last_seq,
         current_innings, batting_team, bowling_team, state_json, is_paused
       )
       VALUES ($1, $2, $3, $4, $5, 'live', 1, 0, 1, $3, $4, $6::jsonb, FALSE)
       ON CONFLICT (id) DO NOTHING`,
      [
        'demo',
        'India Legends vs Australia Legends — Live Demo',
        'India Legends',
        'Australia Legends',
        env.DEMO_OVERS,
        JSON.stringify(initialState),
      ],
    );

    await seedAdditionalMatches(client);

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
