import { Router } from 'express';
import { body } from 'express-validator';
import {
  register,
  login,
  logout,
  refresh,
  me,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js';
import { validate } from '../middleware/validate.js';
import { authenticate, requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';

const router = Router();

/** Shared password policy — strength meter in the UI mirrors these rules. */
export const passwordRules = body('password')
  .isString()
  .withMessage('Password is required.')
  .isLength({ min: 8, max: 128 })
  .withMessage('Use at least 8 characters.')
  .matches(/[A-Za-z]/)
  .withMessage('Include at least one letter.')
  .matches(/[0-9]/)
  .withMessage('Include at least one number.');

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Please enter your name (2–80 characters).'),
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
    passwordRules,
    body('confirmPassword')
      .optional({ checkFalsy: true })
      .custom((value, { req }) => value === req.body.password)
      .withMessage('Passwords do not match.'),
  ],
  validate(),
  register,
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
    body('password').isString().notEmpty().withMessage('Password is required.'),
  ],
  validate(),
  login,
);

router.post('/logout', logout);
router.post('/refresh', refresh);

router.get('/me', authenticate, requireAuth, me);

router.post(
  '/verify-email',
  [body('token').isString().notEmpty().withMessage('Verification token is required.')],
  validate(),
  verifyEmail,
);

router.post(
  '/resend-verification',
  authLimiter,
  [body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail()],
  validate(),
  resendVerification,
);

router.post(
  '/forgot-password',
  authLimiter,
  [body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail()],
  validate(),
  forgotPassword,
);

router.post(
  '/reset-password',
  authLimiter,
  [
    body('token').isString().notEmpty().withMessage('Reset token is required.'),
    passwordRules,
  ],
  validate(),
  resetPassword,
);

export default router;
