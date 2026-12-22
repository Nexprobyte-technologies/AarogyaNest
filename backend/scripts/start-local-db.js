import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(backendRoot, '..');
const dataDir = path.join(repoRoot, '.pgdata');
const databaseUrl = new URL(config.databaseUrl);
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

if (!localHosts.has(databaseUrl.hostname) || Number(databaseUrl.port || 5432) !== 55432) {
  console.log('[db] Using configured PostgreSQL; local cluster startup skipped.');
  process.exit(0);
}

if (!fs.existsSync(dataDir)) {
  console.error(`[db] Local PostgreSQL data directory not found: ${dataDir}`);
  console.error('[db] Create the local cluster as described in README.md or configure DATABASE_URL.');
  process.exit(1);
}

const pgCtl = process.env.PG_CTL_PATH
  || (process.platform === 'win32'
    ? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_ctl.exe'
    : 'pg_ctl');
const status = spawnSync(pgCtl, ['status', '-D', dataDir], {
  cwd: repoRoot,
  encoding: 'utf8',
});

if (status.error) {
  console.error(`[db] Could not run pg_ctl at "${pgCtl}": ${status.error.message}`);
  console.error('[db] Install PostgreSQL 18 or set PG_CTL_PATH to pg_ctl.');
  process.exit(1);
}

if (status.status === 0) {
  console.log('[db] Local PostgreSQL is already running.');
  process.exit(0);
}

console.log('[db] Starting local PostgreSQL...');
const start = spawnSync(pgCtl, [
  'start',
  '-D', dataDir,
  '-o', '-p 55432',
  '-l', path.join(dataDir, 'server.log'),
], {
  cwd: repoRoot,
  stdio: 'inherit',
});

if (start.error || start.status !== 0) {
  console.error(`[db] Could not start local PostgreSQL${start.error ? `: ${start.error.message}` : '.'}`);
  console.error('[db] Check .pgdata/server.log and make sure port 55432 is available.');
  process.exit(1);
}
