import { createApp } from './app.js';
import { assertConfig, config } from './config.js';
import { pool } from './db/pool.js';
import { ensureMobileMediaSchema } from './db/mobile-media.js';
import { logError } from './utils/safeLog.js';

assertConfig();
const app = createApp();

async function start() {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    logError('[db] PostgreSQL is not reachable', err);
    console.error('[db] Check DATABASE_URL in backend/.env and make sure the database is running.');
    process.exit(1);
  }

  await ensureMobileMediaSchema();

  const server = app.listen(config.port, () => {
    console.log(`[api] Trunestt API running at http://localhost:${config.port}`);
    console.log(`[api] Health check: http://localhost:${config.port}/api/health`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[api] Port ${config.port} is already in use by another process.`);
      console.error(`[api] Stop the other backend (or change PORT in backend/.env), then start again.`);
      console.error(`[api] Windows: netstat -ano | findstr :${config.port}  then  taskkill /PID <pid> /F`);
    } else {
      logError('[api] Server error', err);
    }
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, shutting down...`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
