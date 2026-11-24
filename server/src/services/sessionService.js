import { env } from '../config/env.js';
import { User, RefreshToken, Notification } from '../models/index.js';
import { generateToken, hashToken } from '../utils/tokens.js';
import { signAccessToken } from '../middleware/auth.js';
import { NOTIFICATION_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

/** Cookie hardening shared by login / refresh / logout. */
export const refreshCookieOptions = (maxAgeMs) => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/api/auth',
  maxAge: maxAgeMs,
});

/**
 * Issue a full session: access JWT (memory) + refresh cookie (httpOnly).
 */
export async function issueSession(user, { remember = false, req } = {}) {
  const days = remember ? env.refreshExpiresDays : 1;
  const raw = generateToken();

  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    userAgent: (req?.headers['user-agent'] || '').slice(0, 300),
    ip: req?.ip || '',
    remember,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken: raw,
    maxAgeMs: days * 24 * 60 * 60 * 1000,
  };
}

/** Revoke a single session (logout). */
export async function revokeSession(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne({ tokenHash: hashToken(rawToken) }, { $set: { revokedAt: new Date() } });
}

/** Revoke every session for a user (password change / admin action). */
export async function revokeAllSessions(userId) {
  await RefreshToken.updateMany({ user: userId }, { $set: { revokedAt: new Date() } });
}

/** Create an in-app notification (fire and forget, never blocks the response). */
export function notify({ user, type = NOTIFICATION_TYPES.WELCOME, title, message, link = '', metadata = {} }) {
  if (!user) return Promise.resolve(null);
  return Notification.create({ user, type, title, message, link, metadata }).catch((err) => {
    logger.warn('Notification write failed', { message: err.message });
    return null;
  });
}

/** Prune expired sessions opportunistically. */
export async function pruneSessions() {
  await RefreshToken.deleteMany({
    $or: [{ expiresAt: { $lte: new Date() } }, { revokedAt: { $ne: null } }],
  });
}

export default { issueSession, revokeSession, revokeAllSessions, notify, refreshCookieOptions };
