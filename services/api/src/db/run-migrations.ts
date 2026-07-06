/**
 * Standalone migration runner.
 *
 * Usage: pnpm --filter @glm-command/api db:migrate:sql
 *
 * Connects to DATABASE_URL, runs all .sql files in db/migrations/ in
 * alphabetical order, and tracks applied migrations in a
 * `__migrations` table. Idempotent — safe to run multiple times.
 *
 * This is simpler than drizzle-kit migrate (which requires the drizzle
 * journal file) and works with raw SQL files.
 */

import 'dotenv/config';
import { Pool } from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, '..', '..', 'db', 'migrations');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url });
  try {
    // Ensure migrations tracking table exists.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS __migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    // List migration files in order.
    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    console.log(`Found ${files.length} migration files`);

    // Check which are already applied.
    const applied = await pool.query('SELECT filename FROM __migrations');
    const appliedSet = new Set(applied.rows.map((r) => r.filename));

    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`  SKIP ${file} (already applied)`);
        continue;
      }
      const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
      console.log(`  APPLY ${file}…`);
      await pool.query('BEGIN');
      try {
        await pool.query(sql);
        await pool.query('INSERT INTO __migrations (filename) VALUES ($1)', [file]);
        await pool.query('COMMIT');
        console.log(`    ✓ applied`);
      } catch (e) {
        await pool.query('ROLLBACK');
        console.error(`    ✗ failed:`, e);
        process.exit(1);
      }
    }
    console.log('Migrations complete.');
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
