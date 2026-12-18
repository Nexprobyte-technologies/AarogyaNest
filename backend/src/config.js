import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env') });

const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const config = {
  port: num(process.env.PORT, 4000),
  databaseUrl:
    process.env.DATABASE_URL || 'postgres://postgres@localhost:55432/aarogyanest',
  jwtSecret: process.env.JWT_SECRET || 'aarogyanest-dev-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  platformFee: num(process.env.PLATFORM_FEE, 49),
  backendRoot: path.resolve(here, '..'),
};
