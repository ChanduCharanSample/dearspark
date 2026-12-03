import { Router } from 'express';
import {
  listLetters,
  overview,
  createLetter,
  getLetter,
  updateLetter,
  deleteLetter,
  sealLetter,
  revokeShareLink,
  openLetter,
  archiveLetter,
  reactToLetter,
  reportLetter,
} from '../controllers/letterController.js';
import { authenticate, requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate);

/** Collection routes — fixed order matters: `/overview` before `/:id`. */
router.get('/', requireAuth, listLetters);
router.get('/overview', requireAuth, overview);
router.post('/', requireAuth, writeLimiter, createLetter);

/** Per-letter routes. */
router.get('/:id', requireAuth, getLetter);
router.patch('/:id', requireAuth, writeLimiter, updateLetter);
router.delete('/:id', requireAuth, deleteLetter);

/** The signature moment — verification is enforced server side. */
router.post('/:id/seal', requireAuth, requireVerifiedEmail, writeLimiter, sealLetter);

/** Private shareable link. */
router.post('/:id/share/revoke', requireAuth, writeLimiter, revokeShareLink);

/** Opening works for the addressee (account) or the emailed one-time link. */
router.post('/:id/open', openLetter);
router.post('/:id/archive', requireAuth, archiveLetter);

/** Public engagement. */
router.post('/:id/reactions', requireAuth, writeLimiter, reactToLetter);
router.post('/:id/report', requireAuth, writeLimiter, reportLetter);

export default router;
