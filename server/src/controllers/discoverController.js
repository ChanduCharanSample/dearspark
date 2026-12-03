import { query, param, body } from 'express-validator';
import { Letter, Reaction, Settings } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { publicView } from '../utils/letterViews.js';
import { CATEGORY_LABELS, CATEGORIES, LETTER_STATUS, PAGE_SIZE, REACTION_TYPES } from '../utils/constants.js';

/**
 * GET /api/discover — "Sparks From Somewhere".
 *
 * Privacy rules enforced here:
 *  - only published, public, moderator-visible Sparks
 *  - serialized through publicView() which drops every identity field
 *  - sender/recipient are never queried into the response at all
 */
export const discover = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 24 }),
  query('category').optional().isIn(CATEGORIES),
  validate(),
  asyncHandler(async (req, res) => {
    const settings = await Settings.getPlatform();
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || PAGE_SIZE, 24);

    const filter = {
      isPublic: true,
      'moderation.status': 'VISIBLE',
      status: { $in: ['DELIVERED', 'OPENED', 'ARCHIVED'] },
      deliveredAt: { $ne: null },
    };

    if (settings.maintenanceMode && req.user?.role !== 'ADMIN') {
      filter.isPublic = false; // hide the feed during maintenance for everyone but admins
    }

    if (req.query.category && CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }

    const sortMap = {
      recent: { deliveredAt: -1 },
      loved: { reactionTotal: -1, deliveredAt: -1 },
      quiet: { reactionTotal: 1, deliveredAt: -1 },
    };
    const sort = sortMap[req.query.sort] || sortMap.recent;

    const [items, total] = await Promise.all([
      Letter.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
      Letter.countDocuments(filter),
    ]);

    // Viewer's own reactions (null when signed out) — batched in one query.
    let viewerReactions = new Map();
    if (req.user) {
      const rows = await Reaction.find({
        user: req.user._id,
        letter: { $in: items.map((l) => l._id) },
      }).select('letter type');
      viewerReactions = new Map(rows.map((r) => [r.letter.toString(), r.type]));
    }

    res.json({
      success: true,
      data: items.map((letter) =>
        publicView(letter, { viewerReaction: viewerReactions.get(letter._id.toString()) ?? null }),
      ),
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
        hasMore: page * limit < total,
      },
      meta: {
        title: 'Sparks From Somewhere',
        subtitle: 'Words written by people who chose not to sign their name.',
        categories: CATEGORIES.map((key) => ({ key, label: CATEGORY_LABELS[key] })),
        reactionTypes: REACTION_TYPES,
      },
    });
  }),
];

/** GET /api/discover/:id — a single public Spark, still fully anonymised. */
export const discoverDetail = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findOne({
      _id: req.params.id,
      isPublic: true,
      'moderation.status': 'VISIBLE',
      // A scheduled Public Spark must never be addressable before it publishes.
      status: { $in: [LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED, LETTER_STATUS.ARCHIVED] },
      deliveredAt: { $ne: null },
    });

    if (!letter) throw ApiError.notFound('That Spark has drifted away.', 'NOT_FOUND');

    let viewerReaction = null;
    if (req.user) {
      const existing = await Reaction.findOne({ letter: letter._id, user: req.user._id }).select('type');
      viewerReaction = existing?.type ?? null;
    }

    res.json({ success: true, data: publicView(letter, { viewerReaction }) });
  }),
];

/** GET /api/discover/meta — feed filters for the UI. */
export const discoverMeta = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: {
      title: 'Sparks From Somewhere',
      subtitle: 'Words written by people who chose not to sign their name.',
      categories: CATEGORIES.map((key) => ({ key, label: CATEGORY_LABELS[key] })),
      reactions: Object.keys(REACTION_TYPES),
      reactable: true,
    },
  });
});

/** Unused placeholder kept out of the public surface on purpose. */
export const _assertNeverPublic = (letter) => {
  const view = publicView(letter);
  const forbidden = ['sender', 'recipient', 'recipientEmail', 'recipientName'];
  return forbidden.every((key) => !(key in view));
};

export default { discover, discoverDetail, discoverMeta };
