import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Rate limiting tiers.
 * Tests skip limits entirely so suites never flake.
 */

const skipTests = () => env.isTest;

const handler = (message) => (_req, res) => {
  res.status(429).json({
    success: false,
    error: { message, code: 'RATE_LIMITED', retryAfter: res.getHeader('Retry-After') ?? null },
  });
};

/** General API traffic. */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTests,
  handler: handler('Too many requests. Please slow down for a moment.'),
});

/** Login / register / password recovery — brute force surface. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTests,
  handler: handler('Too many attempts from this device. Please wait a few minutes and try again.'),
});

/** Creating content (letters, reactions, reports). */
export const writeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTests,
  handler: handler('You are writing too quickly. Take a breath and try again shortly.'),
});

/** Private-link opening — high-entropy token, tight limit. */
export const shareLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTests,
  handler: handler('Slow down a little — Sparks are meant to be read slowly.'),
});

/** Public discovery feed — keeps scrapers polite. */
export const readLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTests,
  handler: handler('Slow down a little — Sparks are meant to be read slowly.'),
});

export default { apiLimiter, authLimiter, writeLimiter, readLimiter, shareLimiter };
