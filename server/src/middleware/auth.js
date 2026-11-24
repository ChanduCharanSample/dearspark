import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, RefreshToken } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashToken } from '../utils/tokens.js';
import { USER_STATUS } from '../utils/constants.js';

/**
 * Authentication & authorization.
 *
 * ACCESS TOKENS
 *   - short lived JWT (default 15 min), sent as `Authorization: Bearer …`
 *   - payload: { sub, role, tv } where `tv` is the user's tokenVersion
 *   - tokenVersion lets us invalidate every outstanding JWT the instant a
 *     password changes, without a Redis blacklist.
 *
 * REFRESH SESSIONS
 *   - opaque 48 byte token in an httpOnly, sameSite cookie (`ds_rt`)
 *   - only the SHA-256 digest is stored server side
 *
 * The client keeps the access token in memory only; on boot it calls
 * `/api/auth/refresh` to obtain a fresh one.
 */

export function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, tv: user.tokenVersion ?? 0 },
    env.jwtSecret,
    { expiresIn: `${env.jwtExpiresMin}m` },
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

/** Extract the bearer token from the request. */
function readBearer(req) {
  const header = req.headers.authorization || req.headers.Authorization;
  if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

/**
 * Attaches `req.user` when a valid access token is present.
 * Does NOT reject anonymous requests — use `requireAuth` for that.
 */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = readBearer(req);
  if (!token) return next();

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(ApiError.unauthorized('Your session expired. Please sign in again.', 'TOKEN_EXPIRED'));
    }
    return next(ApiError.unauthorized('Your session is no longer valid.', 'TOKEN_INVALID'));
  }

  // tokenVersion is select:false — it must be loaded for the staleness check.
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) return next(ApiError.unauthorized('Your account no longer exists.', 'USER_NOT_FOUND'));
  if (user.status !== USER_STATUS.ACTIVE) {
    return next(ApiError.forbidden('This account has been deactivated. Contact support.', 'ACCOUNT_DEACTIVATED'));
  }
  if ((user.tokenVersion ?? 0) !== payload.tv) {
    return next(ApiError.unauthorized('Your session expired. Please sign in again.', 'TOKEN_STALE'));
  }

  req.user = user;
  next();
});

/** 401 when nobody is signed in. */
export const requireAuth = (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized('Please sign in to continue.', 'AUTH_REQUIRED'));
  next();
};

/** 403 when the account has not verified its email address. */
export const requireVerifiedEmail = (req, _res, next) => {
  if (!req.user?.isEmailVerified) {
    return next(
      ApiError.forbidden(
        'Please verify your email address to seal Sparks.',
        'EMAIL_NOT_VERIFIED',
      ),
    );
  }
  next();
};

/**
 * Admin gate — the ONLY place role is decided.
 * Request bodies, query strings and localStorage roles are never consulted.
 */
export const requireAdmin = (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized('Please sign in to continue.', 'AUTH_REQUIRED'));
  if (req.user.role !== 'ADMIN') {
    return next(ApiError.forbidden('Administrator access is required.', 'ADMIN_REQUIRED'));
  }
  next();
};

/** Optional refresh-session lookup (used by /auth/refresh). */
export async function findRefreshSession(rawToken) {
  if (!rawToken) return null;
  const session = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) }).populate(
    'user',
    'name email role status isEmailVerified tokenVersion',
  );
  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  const user = session.user;
  if (!user || user.status !== USER_STATUS.ACTIVE) return null;
  if ((user.tokenVersion ?? 0) !== (session.tokenVersion ?? user.tokenVersion ?? 0)) return null;
  return session;
}

export default { authenticate, requireAuth, requireAdmin, requireVerifiedEmail, signAccessToken };
