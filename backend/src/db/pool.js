import pg from 'pg';
import { config } from '../config.js';
import { logError } from '../utils/safeLog.js';

const { Pool } = pg;

// Return DATE columns (OID 1082) as plain 'YYYY-MM-DD' strings so scheduled
// dates never shift because of server/client timezones.
pg.types.setTypeParser(1082, (value) => value);

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  allowExitOnIdle: true,
});

pool.on('error', (err) => {
  logError('[pg] idle client error', err);
});

export const query = (text, params) => pool.query(text, params);

/** Run a callback inside a single transaction. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore rollback errors */
    }
    throw err;
  } finally {
    client.release();
  }
}
