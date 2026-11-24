import { Router } from 'express';
import {
  listNotifications,
  markRead,
  markAllRead,
  removeNotification,
} from '../controllers/notificationController.js';
import { authenticate, requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, requireAuth);

router.get('/', listNotifications);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);
router.delete('/:id', removeNotification);

export default router;
