import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env') });

const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const DEV_DATABASE_URL = 'postgres://postgres@localhost:55432/aarogyanest';
const DEV_JWT_SECRET = 'aarogyanest-dev-secret';

export const config = {
  env: nodeEnv,
  isProduction,
  port: num(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || (isProduction ? '' : DEV_DATABASE_URL),
  jwtSecret: process.env.JWT_SECRET || (isProduction ? '' : DEV_JWT_SECRET),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  platformFee: num(process.env.PLATFORM_FEE, 49),
  backendRoot: path.resolve(here, '..'),
};

const PLACEHOLDER_SECRETS = new Set([
  'change-this-secret-in-production',
  'replace-with-a-random-secret-at-least-32-characters',
  'aarogyanest-local-dev-secret-2026',
  'aarogyanest-dev-secret',
  'secret',
  'changeme',
]);

/**
 * Fail fast when required production configuration is missing or insecure.
 * Development and test environments keep their zero-config local defaults.
 */
export function assertConfig() {
  const problems = [];

  if (!config.databaseUrl) {
    problems.push('DATABASE_URL is required.');
  }
  if (!config.jwtSecret) {
    problems.push('JWT_SECRET is required.');
  }

  if (config.isProduction && config.jwtSecret) {
    const upper = config.jwtSecret.toUpperCase();
    if (
      config.jwtSecret.length < 32 ||
      PLACEHOLDER_SECRETS.has(config.jwtSecret) ||
      PLACEHOLDER_SECRETS.has(config.jwtSecret.toLowerCase()) ||
      upper.includes('CHANGE-THIS-SECRET') ||
      upper.includes('REPLACE-WITH')
    ) {
      problems.push('JWT_SECRET must be a strong, unique value of at least 32 characters in production.');
    }
  }

  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) {
    problems.push('PORT must be a valid port number.');
  }

  if (problems.length) {
    throw new Error(`[config] Invalid environment configuration: ${problems.join(' ')}`);
  }
}
