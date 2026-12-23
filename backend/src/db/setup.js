import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { logError } from '../utils/safeLog.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function setupDatabase() {
  const sql = await fs.readFile(path.join(here, 'schema.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('[db] schema applied (all tables recreated)');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  setupDatabase()
    .then(() => pool.end())
    .catch(async (err) => {
      logError('[db] setup failed', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
