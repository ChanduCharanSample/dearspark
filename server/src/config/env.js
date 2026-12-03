import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

/**
 * Environment loader + validator.
 *
 * - Loads `server/.env` no matter where the process was started from.
 * - Never hardcodes secrets: in development, a missing JWT_SECRET produces a
 *   random per-process secret (sessions simply reset on restart) and logs a
 *   warning. In production a missing secret is a fatal startup error.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, '..', '..');

for (const candidate of [
  path.join(serverRoot, '.env'),
  path.join(process.cwd(), '.env'),
]) {
  if (fs.existsSync(candidate)) dotenv.config({ path: candidate, override: false });
}

const isTest = process.env.NODE_ENV === 'test';
const isProduction = process.env.NODE_ENV === 'production';

function requireInProduction(name) {
  const value = process.env[name];
  if (!value && isProduction) {
    // eslint-disable-next-line no-console
    console.error(`\n✖ Missing required environment variable: ${name}\n`);
    process.exit(1);
  }
  return value;
}

let jwtSecret = process.env.JWT_SECRET?.trim();
if (!jwtSecret) {
  if (isProduction) requireInProduction('JWT_SECRET');
  jwtSecret = (await import('node:crypto')).randomBytes(48).toString('base64url');
  if (!isTest) {
    // eslint-disable-next-line no-console
    console.warn(
      '⚠ JWT_SECRET is not set — using a random secret for this process only. Sessions will not survive a restart. Set it in server/.env (see .env.example).',
    );
  }
} else if (jwtSecret.length < 32 && isProduction) {
  // eslint-disable-next-line no-console
  console.error('✖ JWT_SECRET must be at least 32 characters in production.\n');
  process.exit(1);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  isTest,
  isDev: !isProduction && !isTest,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/dearspark',
  jwtSecret,
  jwtExpiresMin: Number(process.env.JWT_EXPIRES_MIN) || 15,
  refreshExpiresDays: Number(process.env.REFRESH_EXPIRES_DAYS) || 30,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  // Explicit frontend origin for generated links (e.g. /open-spark); falls back to CLIENT_URL.
  frontendUrl: process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173',
  apiUrl: process.env.API_URL || `http://localhost:${Number(process.env.PORT) || 5000}`,
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  emailFrom: process.env.EMAIL_FROM || 'DearSpark <no-reply@dearspark.app>',
  scheduler: {
    enabled: (process.env.SCHEDULER_ENABLED ?? 'true') !== 'false',
    cron: process.env.SCHEDULER_CRON || '*/1 * * * *',
  },
  admin: {
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
  },
  cookieName: 'ds_rt',
};

export default env;
