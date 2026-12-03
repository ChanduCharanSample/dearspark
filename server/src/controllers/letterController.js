import { body, param, query } from 'express-validator';
import { Letter, Reaction, Report, Settings, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanLine, cleanText, normaliseEmail } from '../utils/sanitize.js';
import { generateToken, hashToken, verifyToken } from '../utils/tokens.js';
import { validate } from '../middleware/validate.js';
import { deliverLetter, deliverSideEffects, notifySenderOfOpen, resolveRecipientUser } from '../services/deliveryService.js';
import { notify } from '../services/sessionService.js';
import { sendEmail } from '../services/emailService.js';
import { sparkScheduledTemplate, reactionTemplate } from '../templates/emailTemplates.js';
import { ownerView, recipientView, ownerCard, recipientCard, reactionSummary } from '../utils/letterViews.js';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  DELIVERY_MODES,
  DELIVERY_TYPES,
  LETTER_STATUS,
  NOTIFICATION_TYPES,
  PAGE_SIZE,
  REACTION_TYPES,
  RECIPIENT_TYPES,
  REPORT_REASONS,
} from '../utils/constants.js';
import { env } from '../config/env.js';

/** Human readable arrival label, e.g. "12 March 2027 at 09:00". */
export function arrivalLabel(date) {
  if (!date) return 'soon';
  return new Date(date).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ─────────────────────────────────────────────────────────────
// Access rules
// ─────────────────────────────────────────────────────────────

const isOwner = (letter, user) => Boolean(user?._id) && letter.sender.toString() === user._id.toString();

async function matchesRecipient(letter, user) {
  if (letter.recipient && letter.recipient.toString() === user._id.toString()) return true;
  if (letter.recipientEmail && letter.recipientEmail === user.email) return true;
  return false;
}

/** Full read access for the author. */
function assertOwner(letter, user) {
  if (!isOwner(letter, user)) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
}

/**
 * Read access for an addressee: only after the scheduler has delivered it.
 * Before that moment the letter does not exist as far as they are concerned.
 */
async function assertRecipient(letter, user) {
  const matches = await matchesRecipient(letter, user);
  if (!matches) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
  if (!letter.isReadableByRecipient()) {
    throw ApiError.notFound('That Spark has not arrived yet.', 'NOT_DELIVERED');
  }
}

// ─────────────────────────────────────────────────────────────
// GET /api/letters — "My Sparks" (sent) and inbox
// ─────────────────────────────────────────────────────────────
export const listLetters = [
  query('view').optional().isIn(['sent', 'inbox']).withMessage('view must be sent or inbox.'),
  query('status').optional().isString(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  validate(),
  asyncHandler(async (req, res) => {
    const view = req.query.view === 'inbox' ? 'inbox' : 'sent';
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || PAGE_SIZE, 50);

    const filter = {};
    const statusParam = String(req.query.status || '').toUpperCase().replace(/\s/g, '');
    const statuses = statusParam
      ? statusParam.split(',').filter((s) => Object.values(LETTER_STATUS).includes(s))
      : [];

    if (view === 'sent') {
      filter.sender = req.user._id;
      if (req.query.anonymous === 'true') filter.isAnonymous = true;
      if (statuses.length) filter.status = { $in: statuses };
      else filter.status = { $ne: LETTER_STATUS.ARCHIVED };
    } else {
      // Inbox: anything addressed to me that has actually arrived.
      filter.$or = [{ recipient: req.user._id }, { recipientEmail: req.user.email }];
      // Dual delivery: PRIVATE_LINK-only Sparks are not inbox items. `$nin`
      // keeps pre-existing letters (no deliveryMode field) visible.
      filter.deliveryMode = { $nin: ['PRIVATE_LINK'] };
      filter.status = { $in: [LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED] };
      filter.deliveredAt = { $ne: null };
      if (req.query.unread === 'true') filter.status = LETTER_STATUS.DELIVERED;
    }

    if (req.query.category && CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }

    const q = String(req.query.q || '').trim();
    if (q.length >= 2) {
      filter.title = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const [items, total] = await Promise.all([
      Letter.find(filter)
        .sort(view === 'inbox' ? { deliveredAt: -1 } : { createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Letter.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items.map((letter) => (view === 'inbox' ? recipientCard(letter) : ownerCard(letter))),
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
        hasMore: page * limit < total,
      },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/letters/overview — dashboard counters
// ─────────────────────────────────────────────────────────────
export const overview = asyncHandler(async (req, res) => {
  const now = new Date();
  const [totals, inboxUnread] = await Promise.all([
    Letter.aggregate([
      { $match: { sender: req.user._id } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          anonymous: { $sum: { $cond: ['$isAnonymous', 1, 0] } },
          public: { $sum: { $cond: ['$isPublic', 1, 0] } },
        },
      },
    ]),
    Letter.countDocuments({
      $or: [{ recipient: req.user._id }, { recipientEmail: req.user.email }],
      status: LETTER_STATUS.DELIVERED,
      deliveredAt: { $ne: null },
    }),
  ]);

  const byStatus = Object.fromEntries(totals.map((row) => [row._id, row.count]));
  const count = (status) => byStatus[status] || 0;

  res.json({
    success: true,
    data: {
      total: totals.reduce((sum, row) => sum + row.count, 0),
      drafts: count(LETTER_STATUS.DRAFT),
      scheduled: count(LETTER_STATUS.SCHEDULED),
      delivered: count(LETTER_STATUS.DELIVERED) + count(LETTER_STATUS.OPENED),
      opened: count(LETTER_STATUS.OPENED),
      archived: count(LETTER_STATUS.ARCHIVED),
      anonymous: totals.reduce((sum, row) => sum + row.anonymous, 0),
      public: totals.reduce((sum, row) => sum + row.public, 0),
      inboxUnread,
      nextArrival: await nextArrival(req.user._id),
      now: now.toISOString(),
    },
  });
});

async function nextArrival(userId) {
  const next = await Letter.findOne({
    sender: userId,
    status: LETTER_STATUS.SCHEDULED,
    scheduledFor: { $gte: new Date() },
  }).sort({ scheduledFor: 1 });
  if (!next) return null;
  return { id: next._id.toString(), title: next.title, scheduledFor: next.scheduledFor };
}

// ─────────────────────────────────────────────────────────────
// POST /api/letters — create a draft
// ─────────────────────────────────────────────────────────────
export const createLetter = [
  body('title').optional({ nullable: true }).trim().isLength({ max: 200 }),
  body('content').optional({ nullable: true }).isLength({ max: 20_000 }),
  body('category').optional().isIn(CATEGORIES),
  body('recipientType').optional().isIn(Object.values(RECIPIENT_TYPES)),
  body('deliveryMode').optional().isIn(Object.values(DELIVERY_MODES)).withMessage('Unknown delivery mode.'),
  validate(),
  asyncHandler(async (req, res) => {
    const settings = await Settings.getPlatform();

    const recipientType = req.body.recipientType || RECIPIENT_TYPES.SELF;
    const isPublic = recipientType === RECIPIENT_TYPES.PUBLIC;
    // An Anonymous letter is anonymous *by category*; a Public one is anonymous
    // unless the author explicitly signs it. Private destinations inherit the
    // category's posture, so “Anonymous” never quietly becomes a signed letter.
    const categoryIsAnonymous = req.body.category === 'ANONYMOUS';
    const isAnonymous = req.body.isAnonymous ?? (isPublic || categoryIsAnonymous);

    if (isPublic && !settings.publicPublishingEnabled) {
      throw ApiError.forbidden('Public Sparks are temporarily paused by the moderators.', 'PUBLIC_DISABLED');
    }
    if (isPublic && req.user.privacy?.allowPublicSparks === false) {
      throw ApiError.forbidden(
        'Public Sparks are turned off in your privacy settings. Enable them in your profile first.',
        'PUBLIC_DISABLED_FOR_USER',
      );
    }

    // Recipient details exist ONLY for PERSON. Every other destination keeps
    // the Spark for the sender (SELF / ANONYMOUS) or for the world (PUBLIC) — a
    // stale recipient address must never travel with a re-created draft.
    const carriesRecipient = recipientType === RECIPIENT_TYPES.PERSON;

    const letter = await Letter.create({
      sender: req.user._id,
      title: cleanLine(req.body.title || ''),
      content: cleanText(req.body.content || ''),
      signature: cleanLine(req.body.signature || ''),
      category: req.body.category && CATEGORIES.includes(req.body.category) ? req.body.category : 'CUSTOM',
      recipientType,
      recipientName: carriesRecipient ? cleanLine(req.body.recipientName || '') : '',
      recipientEmail: carriesRecipient && req.body.recipientEmail ? normaliseEmail(req.body.recipientEmail) : null,
      isAnonymous,
      isPublic,
      status: LETTER_STATUS.DRAFT,
      deliveryType: DELIVERY_TYPES.SCHEDULED,
      deliveryMode: Object.values(DELIVERY_MODES).includes(req.body.deliveryMode) ? req.body.deliveryMode : DELIVERY_MODES.IN_APP,
    });

    res.status(201).json({ success: true, data: ownerView(letter) });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/letters/:id
// ─────────────────────────────────────────────────────────────
export const getLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');

    if (isOwner(letter, req.user)) {
      return res.json({ success: true, data: ownerView(letter) });
    }

    await assertRecipient(letter, req.user);
    return res.json({ success: true, data: recipientView(letter) });
  }),
];

// ─────────────────────────────────────────────────────────────
// PATCH /api/letters/:id — edit a draft or a waiting Spark
// ─────────────────────────────────────────────────────────────
export const updateLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  body('title').optional({ nullable: true }).trim().isLength({ max: 200 }),
  body('content').optional({ nullable: true }).isLength({ max: 20_000 }),
  body('deliveryMode').optional().isIn(Object.values(DELIVERY_MODES)).withMessage('Unknown delivery mode.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    assertOwner(letter, req.user);

    const editable = [LETTER_STATUS.DRAFT, LETTER_STATUS.SCHEDULED];
    if (!editable.includes(letter.status)) {
      throw ApiError.badRequest(
        'This Spark has already been sealed for delivery and can no longer be edited.',
        'NOT_EDITABLE',
      );
    }

    // The destination (and therefore the whole privacy posture) is decided at
    // creation. Changing it later would silently rewrite who a Spark is for —
    // the client retires + re-creates the draft instead, which keeps the audit
    // trail honest.
    if (req.body.recipientType !== undefined && req.body.recipientType !== letter.recipientType) {
      throw ApiError.badRequest('The destination of a Spark cannot be changed after creation.', 'NOT_EDITABLE');
    }

    if (req.body.title !== undefined) letter.title = cleanLine(req.body.title);
    if (req.body.content !== undefined) letter.content = cleanText(req.body.content);
    if (req.body.signature !== undefined) letter.signature = cleanLine(req.body.signature);
    if (req.body.category !== undefined && CATEGORIES.includes(req.body.category)) {
      letter.category = req.body.category;
    }
    if (req.body.recipientName !== undefined) letter.recipientName = cleanLine(req.body.recipientName);
    if (req.body.recipientEmail !== undefined) {
      letter.recipientEmail = req.body.recipientEmail ? normaliseEmail(req.body.recipientEmail) : null;
    }
    if (req.body.isAnonymous !== undefined) letter.isAnonymous = req.body.isAnonymous === true;
    if (req.body.deliveryMode !== undefined && Object.values(DELIVERY_MODES).includes(req.body.deliveryMode)) {
      letter.deliveryMode = req.body.deliveryMode;
    }

    await letter.save();
    res.json({ success: true, data: ownerView(letter) });
  }),
];

// ─────────────────────────────────────────────────────────────
// DELETE /api/letters/:id — remove a draft or withdraw a waiting Spark
// ─────────────────────────────────────────────────────────────
export const deleteLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    assertOwner(letter, req.user);

    if (letter.status === LETTER_STATUS.DELIVERED || letter.status === LETTER_STATUS.OPENED) {
      throw ApiError.badRequest(
        'This Spark has already arrived. Archive it instead of deleting it.',
        'ALREADY_DELIVERED',
      );
    }

    await letter.deleteOne();
    res.json({ success: true, data: { message: 'The draft has been removed.' } });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/seal — the moment of commitment
// ─────────────────────────────────────────────────────────────
export const sealLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  body('scheduledFor').optional({ nullable: true }).isISO8601().withMessage('scheduledFor must be a valid date.'),
  body('deliveryType').optional().isIn(Object.values(DELIVERY_TYPES)),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    assertOwner(letter, req.user);

    if (letter.status !== LETTER_STATUS.DRAFT && letter.status !== LETTER_STATUS.SCHEDULED) {
      throw ApiError.badRequest('This Spark is already sealed.', 'ALREADY_SEALED');
    }
    if (!req.user.isEmailVerified) {
      throw ApiError.forbidden(
        'Verify your email address before sealing Sparks.',
        'EMAIL_NOT_VERIFIED',
      );
    }

    // ── Content validation ──
    if (!letter.title || letter.title.trim().length < 1) {
      throw ApiError.validation(
        'Your Spark needs a title before it can be sealed.',
        { title: 'Give your Spark a title.' },
        'TITLE_REQUIRED',
      );
    }
    if (!letter.content || letter.content.trim().length < 10) {
      throw ApiError.validation(
        'Write a few words before sealing your Spark.',
        { content: 'A Spark needs at least a few words.' },
        'CONTENT_TOO_SHORT',
      );
    }

    // ── Recipient validation ──
    if (letter.recipientType === RECIPIENT_TYPES.PERSON) {
      if (!letter.recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(letter.recipientEmail)) {
        throw ApiError.validation(
          'A Spark for someone else needs their email address.',
          { recipientEmail: 'Enter a valid email address.' },
          'RECIPIENT_REQUIRED',
        );
      }
      if (letter.recipientEmail === req.user.email) {
        throw ApiError.validation(
          'That is your own email — choose “Future Me” instead.',
          { recipientEmail: 'This is your own address.' },
          'RECIPIENT_SELF',
        );
      }
    }

    const settings = await Settings.getPlatform();
    if (letter.recipientType === RECIPIENT_TYPES.PUBLIC) {
      if (!settings.publicPublishingEnabled) {
        throw ApiError.forbidden('Public Sparks are temporarily paused.', 'PUBLIC_DISABLED');
      }
      if (req.user.privacy?.allowPublicSparks === false) {
        throw ApiError.forbidden('Enable public Sparks in your privacy settings first.', 'PUBLIC_DISABLED_FOR_USER');
      }
      if (!letter.isAnonymous && !letter.signature.trim()) {
        throw ApiError.validation(
          'Add a signature, or publish this Spark anonymously.',
          { signature: 'Sign it, or switch anonymous publishing on.' },
          'SIGNATURE_REQUIRED',
        );
      }
    }

    // ── Time validation ──
    const requestedType = req.body.deliveryType || letter.deliveryType || DELIVERY_TYPES.SCHEDULED;
    const now = Date.now();
    let scheduledFor = null;
    let instant = false;

    if (requestedType === DELIVERY_TYPES.INSTANT) {
      instant = true;
    } else {
      const when = req.body.scheduledFor ? new Date(req.body.scheduledFor) : letter.scheduledFor ? new Date(letter.scheduledFor) : null;
      if (!when || Number.isNaN(when.getTime())) {
        throw ApiError.validation(
          'Choose when your Spark should arrive.',
          { scheduledFor: 'Pick a date and time.' },
          'DATE_REQUIRED',
        );
      }
      if (when.getTime() <= now) {
        throw ApiError.validation(
          'Time only moves forward — choose a moment in the future.',
          { scheduledFor: 'This date has already passed.' },
          'DATE_IN_PAST',
        );
      }
      if (when.getTime() > now + 50 * 365 * 24 * 60 * 60 * 1000) {
        throw ApiError.validation(
          'That is a little too far in the future.',
          { scheduledFor: 'Choose a date within the next 50 years.' },
          'DATE_TOO_FAR',
        );
      }
      scheduledFor = when;
    }

    // ── Seal it ──
    // The status transition is claimed ATOMICALLY: two concurrent seal
    // requests (e.g. a double-firing effect) can both pass the read-then-write
    // guard above, but only one findOneAndUpdate can win here. The loser gets
    // ALREADY_SEALED and — crucially — never runs the delivery side effects,
    // so a recipient can never receive the same Spark twice.
    const sealFields = {
      deliveryType: instant ? DELIVERY_TYPES.INSTANT : DELIVERY_TYPES.SCHEDULED,
      scheduledFor: instant ? new Date() : scheduledFor,
      sealedAt: new Date(),
      status: instant ? LETTER_STATUS.DELIVERED : LETTER_STATUS.SCHEDULED,
    };
    if (instant) sealFields.deliveredAt = new Date();

    // A Spark for yourself (or an unaddressed thought) lands in your own
    // inbox, so link it explicitly — the scheduler's delivery side effects
    // rely on this to reach the right person.
    if (letter.recipientType === RECIPIENT_TYPES.SELF || letter.recipientType === RECIPIENT_TYPES.ANONYMOUS) {
      letter.recipient = req.user._id;
      letter.recipientEmail = null;
      sealFields.recipient = req.user._id;
      sealFields.recipientEmail = null;
    }

    await resolveRecipientUser(letter);
    if (letter.recipient) sealFields.recipient = letter.recipient;

    // ── Private shareable link ──
    // Unpredictable CSPRNG token; only its SHA-256 digest is stored; the raw
    // value is returned EXACTLY ONCE in this response. Unlisted, never indexed.
    const wantsShareLink =
      letter.deliveryMode === DELIVERY_MODES.PRIVATE_LINK || letter.deliveryMode === DELIVERY_MODES.BOTH;
    let rawShareToken = null;
    if (wantsShareLink) {
      rawShareToken = generateToken();
      sealFields.shareTokenHash = hashToken(rawShareToken);
      sealFields.shareTokenRevoked = false;
      sealFields.shareTokenCreatedAt = new Date();
      sealFields.shareTokenExpiresAt = null; // no automatic expiry; revocable
      sealFields.hasShareLink = true;
    }

    const claimUpdate = { $set: sealFields };
    // Every letter that actually reaches DELIVERED counts as a delivery
    // attempt — the scheduler increments via the same field when it flips
    // a SCHEDULED letter, so admins never see "delivered, attempts=0".
    if (instant) claimUpdate.$inc = { deliveryAttempts: 1 };

    const sealed = await Letter.findOneAndUpdate(
      {
        _id: letter._id,
        sender: req.user._id,
        status: { $in: [LETTER_STATUS.DRAFT, LETTER_STATUS.SCHEDULED] },
      },
      claimUpdate,
      { new: true },
    );
    if (!sealed) throw ApiError.badRequest('This Spark is already sealed.', 'ALREADY_SEALED');

    if (instant) {
      await deliverSideEffects(sealed);
    } else {
      await notify({
        user: req.user._id,
        type: NOTIFICATION_TYPES.SPARK_SCHEDULED,
        title: 'Your Spark is sealed ✦',
        message: `“${sealed.title}” will arrive on ${arrivalLabel(scheduledFor)}.`,
        link: `/sparks/${sealed._id}`,
      });

      if (req.user.preferences?.emailOnDelivery !== false) {
        const template = sparkScheduledTemplate({ letter: sealed, arrivalLabel: arrivalLabel(scheduledFor) });
        await sendEmail({ to: req.user.email, ...template }).catch(() => {});
      }
    }

    res.json({
      success: true,
      data: {
        ...ownerView(sealed),
        sealed: true,
        message: 'Your words are safe now.',
        // The ONLY time the raw share token leaves the server. Store it now.
        deliveryMode: sealed.deliveryMode,
        shareLink: rawShareToken ? `${env.frontendUrl}/open-spark/${rawShareToken}` : null,
      },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/share/revoke — kill a private share link
// ─────────────────────────────────────────────────────────────
export const revokeShareLink = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id).select('+shareTokenHash +shareTokenExpiresAt');
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    assertOwner(letter, req.user);

    letter.shareTokenRevoked = true;
    letter.hasShareLink = false;
    await letter.save({ validateBeforeSave: false });
    res.json({ success: true, data: ownerView(letter) });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/open — the recipient opens the envelope
// ─────────────────────────────────────────────────────────────
export const openLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id).select('+openTokenHash +openTokenExpiresAt');
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');

    const providedKey = typeof req.body?.k === 'string' ? req.body.k : typeof req.query.k === 'string' ? req.query.k : '';

    let opener = req.user || null;
    let authorized = false;

    if (isOwner(letter, { _id: opener?._id ?? null })) {
      authorized = Boolean(opener);
    }

    if (!authorized && opener) {
      authorized = await matchesRecipient(letter, opener);
    }

    // One-time signed link from the delivery email (works without an account).
    if (!authorized && providedKey) {
      const validKey =
        letter.openTokenHash &&
        verifyToken(providedKey, letter.openTokenHash) &&
        (!letter.openTokenExpiresAt || letter.openTokenExpiresAt.getTime() > Date.now());
      if (validKey) authorized = true;
    }

    if (!authorized) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    if (!letter.isReadableByRecipient() && !isOwner(letter, { _id: opener?._id ?? null })) {
      throw ApiError.notFound('That Spark has not arrived yet.', 'NOT_DELIVERED');
    }

    const firstOpen = letter.status === LETTER_STATUS.DELIVERED;
    if (firstOpen) {
      // Atomic: only the first opener transitions DELIVERED → OPENED.
      const flipped = await Letter.findOneAndUpdate(
        { _id: letter._id, status: LETTER_STATUS.DELIVERED },
        { $set: { status: LETTER_STATUS.OPENED, openedAt: new Date() } },
        { new: true },
      );
      if (flipped) {
        letter.status = LETTER_STATUS.OPENED;
        letter.openedAt = flipped.openedAt;
        if (opener) await notifySenderOfOpen(letter, opener._id);
      }
    }

    res.json({
      success: true,
      data: opener && isOwner(letter, { _id: opener._id }) ? ownerView(letter) : recipientView(letter),
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/archive
// ─────────────────────────────────────────────────────────────
export const archiveLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    assertOwner(letter, req.user);

    if (![LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED].includes(letter.status)) {
      throw ApiError.badRequest('Only delivered Sparks can be archived.', 'NOT_ARCHIVABLE');
    }

    letter.status = LETTER_STATUS.ARCHIVED;
    await letter.save({ validateBeforeSave: false });
    res.json({ success: true, data: ownerView(letter) });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/reactions — emotional, not statistical
// ─────────────────────────────────────────────────────────────
export const reactToLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  body('type').isIn(Object.values(REACTION_TYPES)).withMessage('Unknown reaction type.'),
  validate(),
  asyncHandler(async (req, res) => {
    const settings = await Settings.getPlatform();
    if (!settings.reactionsEnabled) {
      throw ApiError.forbidden('Reactions are paused right now.', 'REACTIONS_DISABLED');
    }

    const letter = await Letter.findById(req.params.id);
    if (!letter || !letter.isPublic || letter.moderation?.status !== 'VISIBLE') {
      throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');
    }
    if (![LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED, LETTER_STATUS.ARCHIVED].includes(letter.status)) {
      throw ApiError.notFound('That Spark does not exist yet.', 'NOT_DELIVERED');
    }

    const type = req.body.type;
    const existing = await Reaction.findOne({ letter: letter._id, user: req.user._id });

    let mode = 'added';
    if (existing && existing.type === type) {
      // Same reaction again → take it back (a gentle, forgiving toggle).
      await existing.deleteOne();
      await Letter.updateOne(
        { _id: letter._id },
        { $inc: { reactionTotal: -1, [`reactionCounts.${type}`]: -1 } },
      );
      mode = 'removed';
    } else if (existing) {
      await Reaction.updateOne({ _id: existing._id }, { $set: { type } });
      await Letter.updateOne(
        { _id: letter._id },
        {
          $inc: {
            [`reactionCounts.${existing.type}`]: -1,
            [`reactionCounts.${type}`]: 1,
          },
        },
      );
      mode = 'changed';
    } else {
      try {
        await Reaction.create({ letter: letter._id, user: req.user._id, type });
      } catch (err) {
        if (err.code === 11000) {
          throw ApiError.conflict('You already reacted to this Spark.', 'ALREADY_REACTED');
        }
        throw err;
      }
      await Letter.updateOne(
        { _id: letter._id },
        { $inc: { reactionTotal: 1, [`reactionCounts.${type}`]: 1 } },
      );
    }

    const updated = await Letter.findById(letter._id);
    const viewerReaction =
      mode === 'removed'
        ? null
        : await Reaction.findOne({ letter: letter._id, user: req.user._id }).then((r) => r?.type ?? null);

    // A new reaction on your public Spark is worth a quiet heads-up.
    if (mode === 'added' && updated.sender.toString() !== req.user._id.toString()) {
      const author = await User.findById(updated.sender).catch(() => null);
      if (author?.preferences?.emailOnReaction !== false && (Number(updated.reactionTotal) || 0) === 1) {
        await sendEmail({
          to: author.email,
          ...reactionTemplate({
            letterTitle: updated.title,
            reactionLabel: REACTION_TYPES[type],
            count: Number(updated.reactionTotal),
          }),
        }).catch(() => {});
      }
      await notify({
        user: updated.sender,
        type: NOTIFICATION_TYPES.REACTION,
        title: 'Your Spark resonated ✨',
        message: `“${updated.title}” received a new reaction.`,
        link: '/discover',
      });
    }

    res.json({ success: true, data: { mode, reactions: reactionSummary(updated, viewerReaction) } });
  }),
];

// ─────────────────────────────────────────────────────────────
// POST /api/letters/:id/report
// ─────────────────────────────────────────────────────────────
export const reportLetter = [
  param('id').isMongoId().withMessage('Invalid Spark id.'),
  body('reason').isIn(REPORT_REASONS).withMessage('Choose a reason.'),
  body('description').optional().trim().isLength({ max: 1000 }),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter || !letter.isPublic) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');

    try {
      await Report.create({
        reportedLetter: letter._id,
        reporter: req.user._id,
        reason: req.body.reason,
        description: cleanLine(req.body.description || '').slice(0, 1000),
      });
    } catch (err) {
      if (err.code === 11000) {
        throw ApiError.conflict('You have already reported this Spark. Our moderators will review it.', 'ALREADY_REPORTED');
      }
      throw err;
    }

    res.status(201).json({
      success: true,
      data: { message: 'Thank you. Our moderators will take a look.' },
    });
  }),
];

export default {
  listLetters,
  overview,
  createLetter,
  getLetter,
  updateLetter,
  deleteLetter,
  sealLetter,
  openLetter,
  revokeShareLink,
  archiveLetter,
  reactToLetter,
  reportLetter,
};
