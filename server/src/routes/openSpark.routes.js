import { Router } from 'express';
import { openSpark } from '../controllers/openSparkController.js';

const router = Router();

// Unauthenticated, unlisted, no-store, rate-limited.
router.get('/:token', openSpark);

export default router;
