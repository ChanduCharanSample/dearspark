import { Router } from 'express';
import authRoutes from './auth.routes.js';
import letterRoutes from './letters.routes.js';
import discoverRoutes from './discover.routes.js';
import notificationRoutes from './notifications.routes.js';
import profileRoutes from './profile.routes.js';
import adminRoutes from './admin.routes.js';
import openSparkRoutes from './openSpark.routes.js';
import { apiLimiter } from '../middleware/rateLimit.js';
import { isCaptureMode } from '../services/emailService.js';

const router = Router();

router.use(apiLimiter);

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'dearspark-api',
      time: new Date().toISOString(),
      emailMode: isCaptureMode() ? 'capture' : 'smtp',
    },
  });
});

router.use('/auth', authRoutes);
router.use('/letters', letterRoutes);
router.use('/discover', discoverRoutes);
router.use('/notifications', notificationRoutes);
router.use('/profile', profileRoutes);
router.use('/admin', adminRoutes);
router.use('/open-spark', openSparkRoutes);

export default router;
