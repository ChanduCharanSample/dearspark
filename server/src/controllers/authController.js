import { env } from '../config/env.js';
import { User, Settings } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateToken, hashToken, verifyToken } from '../utils/tokens.js';
import { cleanLine, normaliseEmail } from '../utils/sanitize.js';
import { sendEmail } from '../services/emailService.js';
import { issueSession, revokeSession, revokeAllSessions, notify, refreshCookieOptions } from '../services/sessionService.js';
import { findRefreshSession, signAccessToken } from '../middleware/auth.js';
import {
  verifyEmailTemplate,
  passwordResetTemplate,
} from '../templates/emailTemplates.js';
import { NOTIFICATION_TYPES, USER_STATUS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

const setSessionCookie = (res, session) =>
  res.cookie(env.cookieName, session.refreshToken, refreshCookieOptions(session.maxAgeMs));

// ─────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────
export const register = asyncHandler(async (req, res) => {
  const name = cleanLine(req.body.name);
  const email = normaliseEmail(req.body.email);
  const password = String(req.body.password || '');

  const settings = await Settings.getPlatform();
  if (!settings.signupEnabled) {
    throw ApiError.forbidden('Registration is temporarily closed. Please check back soon.', 'SIGNUP_DISABLED');
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw ApiError.validation(
      'An account with that email already exists. Try signing in instead.',
      { email: 'An account with this email already exists.' },
      'EMAIL_TAKEN',
    );
  }

  const passwordHash = await User.hashPassword(password);
  const rawToken = generateToken();

  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'USER',
    emailVerification: {
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
    },
  });

  await sendVerificationEmail(user, rawToken).catch((err) =>
    logger.warn('Verification email failed', { message: err.message }),
  );

  await notify({
    user: user._id,
    type: NOTIFICATION_TYPES.WELCOME,
    title: 'Welcome to DearSpark ✨',
    message: 'Verify your email, then write your first Spark.',
    link: '/dashboard',
  });

  res.status(201).json({
    success: true,
    data: {
      user: user.toPublicJSON(),
      verificationSent: true,
      message: 'Your account is ready. Check your inbox for the verification link.',
    },
  });
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────
export const login = asyncHandler(async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const password = String(req.body.password || '');
  const remember = req.body.remember === true || req.body.remember === 'true';

  // Deliberately identical error for unknown email and wrong password.
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
  if (!user) throw ApiError.unauthorized('That email and password don’t match.', 'INVALID_CREDENTIALS');

  const ok = await user.comparePassword(password);
  if (!ok) throw ApiError.unauthorized('That email and password don’t match.', 'INVALID_CREDENTIALS');

  if (user.status !== USER_STATUS.ACTIVE) {
    throw ApiError.forbidden(
      'This account has been deactivated. Please contact support.',
      'ACCOUNT_DEACTIVATED',
    );
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const session = await issueSession(user, { remember, req });
  setSessionCookie(res, session);

  res.json({
    success: true,
    data: {
      user: user.toPublicJSON(),
      accessToken: session.accessToken,
      expiresIn: env.jwtExpiresMin * 60,
    },
  });
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/refresh — silent re-auth on page load
// ─────────────────────────────────────────────────────────────
export const refresh = asyncHandler(async (req, res) => {
  const raw = req.cookies?.[env.cookieName];
  const session = await findRefreshSession(raw);

  if (!session) {
    res.clearCookie(env.cookieName, { path: '/api/auth' });
    return res.status(401).json({
      success: false,
      error: { message: 'Your session has expired. Please sign in again.', code: 'SESSION_EXPIRED' },
    });
  }

  // tokenVersion is select:false — without it the fresh access token would be
  // signed with tv:0 and authenticate() would reject it as TOKEN_STALE for any
  // user who ever reset their password (tv >= 1): a permanent 401 loop.
  const user = await User.findById(session.user._id || session.user).select('+tokenVersion');
  if (!user) {
    res.clearCookie(env.cookieName, { path: '/api/auth' });
    return res.status(401).json({
      success: false,
      error: { message: 'Your account no longer exists.', code: 'USER_NOT_FOUND' },
    });
  }

  res.json({
    success: true,
    data: {
      user: user.toPublicJSON(),
      accessToken: signAccessToken(user),
      expiresIn: env.jwtExpiresMin * 60,
    },
  });
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/logout
// ─────────────────────────────────────────────────────────────
export const logout = asyncHandler(async (req, res) => {
  await revokeSession(req.cookies?.[env.cookieName]);
  res.clearCookie(env.cookieName, { path: '/api/auth' });
  res.json({ success: true, data: { message: 'Signed out.' } });
});

// ─────────────────────────────────────────────────────────────
// GET /api/auth/me
// ─────────────────────────────────────────────────────────────
export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user.toPublicJSON() } });
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/verify-email
// ─────────────────────────────────────────────────────────────
export const verifyEmail = asyncHandler(async (req, res) => {
  const token = String(req.body.token || '');
  if (!token) throw ApiError.badRequest('Verification token is missing.', 'TOKEN_MISSING');

  const user = await User.findOne({ 'emailVerification.tokenHash': hashToken(token) }).select(
    '+emailVerification.expiresAt +emailVerification.tokenHash',
  );

  if (user?.isEmailVerified) {
    return res.json({
      success: true,
      data: { alreadyVerified: true, message: 'This email is already verified — go ahead and sign in.' },
    });
  }

  if (!user || !user.emailVerification?.tokenHash || !verifyToken(token, user.emailVerification.tokenHash)) {
    throw ApiError.badRequest('This verification link is not valid.', 'TOKEN_INVALID');
  }
  if (!user.emailVerification.expiresAt || user.emailVerification.expiresAt.getTime() < Date.now()) {
    throw ApiError.badRequest(
      'This verification link has expired. Request a new one below.',
      'TOKEN_EXPIRED',
    );
  }

  // Atomic claim: two concurrent requests with the same link (StrictMode's
  // double-fired effect, a double-clicked tab) must both read "valid" above,
  // but only one findOneAndUpdate can flip isEmailVerified — the loser reports
  // "already verified" instead of firing a second notification.
  const consumed = await User.findOneAndUpdate(
    { _id: user._id, isEmailVerified: false },
    {
      $set: { isEmailVerified: true, 'emailVerification.expiresAt': null },
      // The digest is deliberately kept: replaying a consumed link now simply
      // reports "already verified" instead of a confusing invalid-token error.
    },
    { new: true },
  );
  if (!consumed) {
    return res.json({
      success: true,
      data: { alreadyVerified: true, message: 'This email is already verified — go ahead and sign in.' },
    });
  }

  await notify({
    user: user._id,
    type: NOTIFICATION_TYPES.EMAIL_VERIFIED,
    title: 'Email verified ✨',
    message: 'Your account is fully unlocked. Your first Spark is waiting.',
    link: '/write',
  });

  res.json({ success: true, data: { message: 'Email verified. You can sign in now.' } });
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/resend-verification
// ─────────────────────────────────────────────────────────────
export const resendVerification = asyncHandler(async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const user = await User.findOne({ email });

  // Always answer the same way — never reveal whether an account exists.
  const generic = {
    success: true,
    data: {
      message: 'If that account exists, a fresh verification link is on its way.',
    },
  };

  if (!user || user.isEmailVerified) return res.json(generic);

  const rawToken = generateToken();
  user.emailVerification = {
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
  };
  await user.save({ validateBeforeSave: false });

  await sendVerificationEmail(user, rawToken).catch(() => {});
  return res.json(generic);
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/forgot-password
// ─────────────────────────────────────────────────────────────
export const forgotPassword = asyncHandler(async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const user = await User.findOne({ email });

  const generic = {
    success: true,
    data: {
      message: 'If that account exists, a secure reset link is on its way. It expires in 60 minutes.',
    },
  };

  if (!user) return res.json(generic);

  const rawToken = generateToken();
  user.passwordReset = {
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
  };
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const template = passwordResetTemplate({ name: user.name, resetUrl });
  await sendEmail({ to: user.email, ...template }).catch((err) =>
    logger.warn('Reset email failed', { message: err.message }),
  );

  await notify({
    user: user._id,
    type: NOTIFICATION_TYPES.PASSWORD_RESET,
    title: 'Password reset requested',
    message: 'A password reset link was requested for your account.',
  });

  return res.json(generic);
});

// ─────────────────────────────────────────────────────────────
// POST /api/auth/reset-password
// ─────────────────────────────────────────────────────────────
export const resetPassword = asyncHandler(async (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');

  if (!token) throw ApiError.badRequest('Reset token is missing.', 'TOKEN_MISSING');

  const user = await User.findOne({ 'passwordReset.tokenHash': hashToken(token) }).select(
    '+passwordReset.tokenHash +passwordReset.expiresAt',
  );

  if (!user || !user.passwordReset?.tokenHash || !verifyToken(token, user.passwordReset.tokenHash)) {
    throw ApiError.badRequest('This reset link is not valid.', 'TOKEN_INVALID');
  }
  if (!user.passwordReset.expiresAt || user.passwordReset.expiresAt.getTime() < Date.now()) {
    throw ApiError.badRequest('This reset link has expired. Please request a new one.', 'TOKEN_EXPIRED');
  }

  user.passwordHash = await User.hashPassword(password);
  user.passwordReset = { tokenHash: undefined, expiresAt: undefined };
  user.tokenVersion = (user.tokenVersion ?? 0) + 1; // kill every outstanding session
  await user.save({ validateBeforeSave: false });

  await revokeAllSessions(user._id);

  await notify({
    user: user._id,
    type: NOTIFICATION_TYPES.PASSWORD_RESET,
    title: 'Password updated',
    message: 'Your password was changed and all sessions were signed out.',
  });

  res.json({ success: true, data: { message: 'Your password has been updated. Sign in with the new one.' } });
});

// ── helpers ──────────────────────────────────────────────────
async function sendVerificationEmail(user, rawToken) {
  const verifyUrl = `${env.clientUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const template = verifyEmailTemplate({ name: user.name, verifyUrl });
  return sendEmail({ to: user.email, ...template });
}

export default {
  register,
  login,
  logout,
  refresh,
  me,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
};
