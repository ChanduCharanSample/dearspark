import { body } from 'express-validator';
import { User, Letter, Reaction, Notification } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { cleanLine } from '../utils/sanitize.js';
import { revokeAllSessions } from '../services/sessionService.js';
import { signAccessToken } from '../middleware/auth.js';
import { env } from '../config/env.js';

const AVATAR_COLORS = ['gold', 'peach', 'rose', 'sky', 'sage', 'violet'];

/**
 * PATCH /api/profile — name, avatar, preferences, privacy.
 * A normal user can never change their own role: `role` is not read here.
 */
export const updateProfile = [
  body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2–80 characters.'),
  body('bio').optional({ nullable: true }).trim().isLength({ max: 160 }),
  body('avatar').optional({ nullable: true }).trim().isLength({ max: 400 }),
  body('avatarColor').optional().isIn(AVATAR_COLORS),
  body('preferences').optional().isObject(),
  body('privacy').optional().isObject(),
  validate(),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) throw ApiError.notFound('Account not found.', 'NOT_FOUND');

    if (req.body.name !== undefined) user.name = cleanLine(req.body.name);
    if (req.body.bio !== undefined) user.bio = cleanLine(req.body.bio).slice(0, 160);
    if (req.body.avatar !== undefined) user.avatar = String(req.body.avatar).slice(0, 400);
    if (req.body.avatarColor !== undefined && AVATAR_COLORS.includes(req.body.avatarColor)) {
      user.avatarColor = req.body.avatarColor;
    }

    // Whitelist preference keys — no arbitrary schema keys from the client.
    if (req.body.preferences && typeof req.body.preferences === 'object') {
      const allowed = ['emailOnDelivery', 'emailOnOpen', 'emailOnReaction', 'inAppNotifications'];
      for (const key of allowed) {
        if (typeof req.body.preferences[key] === 'boolean') user.preferences[key] = req.body.preferences[key];
      }
    }
    if (req.body.privacy && typeof req.body.privacy === 'object') {
      const allowed = ['allowPublicSparks', 'showSignatureByDefault'];
      for (const key of allowed) {
        if (typeof req.body.privacy[key] === 'boolean') user.privacy[key] = req.body.privacy[key];
      }
    }

    await user.save({ validateBeforeSave: false });
    res.json({ success: true, data: { user: user.toPublicJSON() } });
  }),
];

/** POST /api/profile/password */
export const changePassword = [
  body('currentPassword').isString().notEmpty().withMessage('Enter your current password.'),
  body('newPassword')
    .isString()
    .isLength({ min: 8, max: 128 })
    .withMessage('Use at least 8 characters.')
    .matches(/[A-Za-z]/)
    .withMessage('Include at least one letter.')
    .matches(/[0-9]/)
    .withMessage('Include at least one number.'),
  validate(),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
    const ok = await user.comparePassword(String(req.body.currentPassword || ''));
    if (!ok) {
      throw ApiError.validation(
        'That current password is not correct.',
        { currentPassword: 'Incorrect password.' },
        'WRONG_PASSWORD',
      );
    }

    user.passwordHash = await User.hashPassword(String(req.body.newPassword));
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save({ validateBeforeSave: false });
    await revokeAllSessions(user._id);

    // Keep the person signed in on the device that made the change.
    const accessToken = signAccessToken(user);

    res.json({
      success: true,
      data: {
        message: 'Password updated. Every other session was signed out.',
        accessToken,
        expiresIn: env.jwtExpiresMin * 60,
      },
    });
  }),
];

/** GET /api/profile/overview — small personal stats block. */
export const profileOverview = asyncHandler(async (req, res) => {
  const [letters, reactionsReceived] = await Promise.all([
    Letter.aggregate([
      { $match: { sender: req.user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Letter.aggregate([
      { $match: { sender: req.user._id, isPublic: true } },
      { $group: { _id: null, total: { $sum: '$reactionTotal' } } },
    ]),
  ]);

  const byStatus = Object.fromEntries(letters.map((r) => [r._id, r.count]));

  res.json({
    success: true,
    data: {
      totalLetters: letters.reduce((s, r) => s + r.count, 0),
      byStatus,
      reactionsReceived: reactionsReceived[0]?.total || 0,
      memberSince: req.user.createdAt,
      isEmailVerified: req.user.isEmailVerified,
    },
  });
});

/** GET /api/profile/sessions — active refresh sessions count. */
export const profileStats = asyncHandler(async (req, res) => {
  const [reactionsGiven, notifications] = await Promise.all([
    Reaction.countDocuments({ user: req.user._id }),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, data: { reactionsGiven, unreadNotifications: notifications } });
});

export default { updateProfile, changePassword, profileOverview, profileStats };
