import { Router } from 'express';
import { discover, discoverDetail, discoverMeta } from '../controllers/discoverController.js';
import { authenticate } from '../middleware/auth.js';
import { readLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate);
router.get('/', readLimiter, discover);
router.get('/meta', discoverMeta);
router.get('/:id', readLimiter, discoverDetail);

export default router;
