import { Router } from 'express';
import {
  updateProfile,
  changePassword,
  profileOverview,
  profileStats,
} from '../controllers/profileController.js';
import { authenticate, requireAuth } from '../middleware/auth.js';
import { authLimiter, writeLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate, requireAuth);

router.get('/overview', profileOverview);
router.get('/stats', profileStats);
router.patch('/', writeLimiter, updateProfile);
router.post('/password', authLimiter, changePassword);

export default router;
