import { Router } from 'express';
import adminController from '../controllers/adminController.js';
import { authenticate, requireAdmin, requireAuth } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/rateLimit.js';

const router = Router();

/**
 * EVERY route below is guarded by requireAdmin on the server.
 * The frontend hides admin navigation for non-admins, but that is only
 * cosmetic — this middleware is the actual boundary.
 */
router.use(authenticate, requireAuth, requireAdmin);

router.get('/dashboard', adminController.dashboard);
router.get('/analytics', adminController.analytics);

router.get('/users', adminController.listUsers);
router.get('/users/:id', adminController.getUser);
router.patch('/users/:id/status', writeLimiter, adminController.updateUserStatus);
router.delete('/users/:id', adminController.deleteUser);

router.get('/letters', adminController.listLetters);
router.get('/letters/:id', adminController.getLetter);
router.patch('/letters/:id/moderation', writeLimiter, adminController.moderateLetter);

router.get('/reports', adminController.listReports);
router.patch('/reports/:id', writeLimiter, adminController.updateReport);

router.get('/settings', adminController.getSettings);
router.patch('/settings', writeLimiter, adminController.updateSettings);

export default router;
