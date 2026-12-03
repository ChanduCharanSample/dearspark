import { param } from 'express-validator';
import { Letter } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { hashToken } from '../utils/tokens.js';
import { CATEGORY_LABELS, LETTER_STATUS } from '../utils/constants.js';
import { shareLimiter } from '../middleware/rateLimit.js';

/**
 * Public, unauthenticated private-link access to a sealed Spark.
 *
 * GET /api/open-spark/:token
 *
 * Security:
 *  - token is a high-entropy CSPRNG value; only its SHA-256 digest is stored
 *  - invalid and revoked links are indistinguishable in effect (no content)
 *  - server time decides readability; frontend countdowns are never trusted
 *  - before delivery: only safe status + scheduledFor, NO letter content
 *  - after delivery: only safe letter fields — never sender/recipient IDs,
 *    emails, account data, or other internal fields
 *  - unlisted + no-store; rate-limited; raw tokens are never logged
 */

const PRIVATE_LINK_SAFE_FIELDS = '+shareTokenHash +shareTokenExpiresAt';

function safeLetter(letter) {
  const anonymous = letter.isAnonymous !== false;
  return {
    title: letter.title || '',
    content: letter.content || '',
    signature: anonymous ? '' : letter.signature || '',
    category: letter.category,
    categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
    deliveredAt: letter.deliveredAt,
    scheduledFor: letter.scheduledFor,
  };
}

export const openSpark = [
  shareLimiter,
  param('token').isLength({ min: 1, max: 200 }).withMessage('Invalid link.'),
  validate(),
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex');

    const rawToken = typeof req.params.token === 'string' ? req.params.token : '';
    if (!rawToken) throw ApiError.notFound('This Spark could not be found.', 'INVALID_LINK');

    const hash = hashToken(rawToken);
    const letter = await Letter.findOne({ shareTokenHash: hash })
      .select(PRIVATE_LINK_SAFE_FIELDS)
      .lean();

    // Unknown token → invalid link (nothing leaks about which letters exist).
    if (!letter || !letter.shareTokenHash) throw ApiError.notFound('This Spark could not be found.', 'INVALID_LINK');

    // Revoked → distinct state, still no content.
    if (letter.shareTokenRevoked) throw ApiError.notFound('This Spark is no longer available.', 'REVOKED_LINK');

    if (letter.shareTokenExpiresAt && new Date(letter.shareTokenExpiresAt).getTime() <= Date.now()) {
      throw ApiError.notFound('This Spark is no longer available.', 'REVOKED_LINK');
    }

    const delivered =
      (letter.status === LETTER_STATUS.DELIVERED ||
        letter.status === LETTER_STATUS.OPENED ||
        letter.status === LETTER_STATUS.ARCHIVED) &&
      Boolean(letter.deliveredAt) &&
      new Date(letter.deliveredAt).getTime() <= Date.now(); // server time only

    if (!delivered) {
      // Safe info before delivery: no content, no sender, no recipient.
      return res.json({
        success: true,
        data: {
          state: 'WAITING',
          message: 'This Spark is still sealed in time.',
          scheduledFor: letter.scheduledFor ?? null,
        },
      });
    }

    return res.json({
      success: true,
      data: {
        state: letter.status === LETTER_STATUS.OPENED ? 'ALREADY_OPENED' : 'DELIVERED',
        letter: safeLetter(letter),
      },
    });
  }),
];

export default { openSpark };
