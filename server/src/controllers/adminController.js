import { param, query, body } from 'express-validator';
import mongoose from 'mongoose';
import { User, Letter, Reaction, Report, Notification, Settings } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { cleanLine, normaliseEmail } from '../utils/sanitize.js';
import { notify, revokeAllSessions } from '../services/sessionService.js';
import { sendEmail } from '../services/emailService.js';
import { adminActionTemplate } from '../templates/emailTemplates.js';
import { CATEGORY_LABELS, LETTER_STATUS, MODERATION_STATUS, NOTIFICATION_TYPES, REPORT_STATUS, REPORT_REASONS, USER_STATUS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

/** Never include author identity for anonymous letters in LIST views. */
const adminLetterCard = (letter) => ({
  id: letter._id.toString(),
  title: letter.title,
  excerpt: (letter.content || '').slice(0, 140),
  category: letter.category,
  categoryLabel: CATEGORY_LABELS[letter.category] || letter.category,
  status: letter.status,
  recipientType: letter.recipientType,
  isAnonymous: letter.isAnonymous,
  isPublic: letter.isPublic,
  isAuthorRedacted: letter.isAnonymous === true,
  moderation: letter.moderation?.status || 'VISIBLE',
  reactionTotal: Number(letter.reactionTotal) || 0,
  scheduledFor: letter.scheduledFor,
  deliveredAt: letter.deliveredAt,
  openedAt: letter.openedAt,
  createdAt: letter.createdAt,
});

// ─────────────────────────────────────────────────────────────
// GET /api/admin/dashboard
// ─────────────────────────────────────────────────────────────
export const dashboard = asyncHandler(async (_req, res) => {
  const since30 = daysAgo(30);
  const since7 = daysAgo(7);

  const [
    userCounts,
    letterCounts,
    reportCounts,
    reactionTotal,
    newUsers30,
    newUsers7,
    newLetters7,
    popularCategories,
    recentUsers,
    dueSoon,
  ] = await Promise.all([
    User.aggregate([
      { $group: { _id: { status: '$status', verified: '$isEmailVerified' }, count: { $sum: 1 } } },
    ]),
    Letter.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Report.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Reaction.countDocuments(),
    User.countDocuments({ createdAt: { $gte: since30 } }),
    User.countDocuments({ createdAt: { $gte: since7 } }),
    Letter.countDocuments({ createdAt: { $gte: since7 } }),
    Letter.aggregate([
      { $match: { createdAt: { $gte: since30 } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    User.find().sort({ createdAt: -1 }).limit(6).select('name email role status createdAt isEmailVerified'),
    Letter.find({ status: LETTER_STATUS.SCHEDULED, scheduledFor: { $gte: new Date() } })
      .sort({ scheduledFor: 1 })
      .limit(5)
      .select('title scheduledFor recipientType'),
  ]);

  const usersByStatus = {};
  let verified = 0;
  for (const row of userCounts) {
    usersByStatus[row._id.status] = (usersByStatus[row._id.status] || 0) + row.count;
    if (row._id.verified) verified += row.count;
  }
  const lettersByStatus = Object.fromEntries(letterCounts.map((r) => [r._id, r.count]));
  const reportsByStatus = Object.fromEntries(reportCounts.map((r) => [r._id, r.count]));

  const totalLetters = letterCounts.reduce((s, r) => s + r.count, 0);
  const delivered = (lettersByStatus.DELIVERED || 0) + (lettersByStatus.OPENED || 0);
  const sealed = delivered + (lettersByStatus.SCHEDULED || 0);

  res.json({
    success: true,
    data: {
      users: {
        total: userCounts.reduce((s, r) => s + r.count, 0),
        active: usersByStatus.ACTIVE || 0,
        deactivated: usersByStatus.DEACTIVATED || 0,
        verified,
        newLast30Days: newUsers30,
        newLast7Days: newUsers7,
      },
      letters: {
        total: totalLetters,
        drafts: lettersByStatus.DRAFT || 0,
        scheduled: lettersByStatus.SCHEDULED || 0,
        delivered,
        opened: lettersByStatus.OPENED || 0,
        archived: lettersByStatus.ARCHIVED || 0,
        newLast7Days: newLetters7,
        deliveryRate: sealed ? Math.round((delivered / sealed) * 1000) / 10 : null,
        openRate: delivered ? Math.round(((lettersByStatus.OPENED || 0) / delivered) * 1000) / 10 : null,
      },
      reports: {
        pending: reportsByStatus.PENDING || 0,
        total: reportCounts.reduce((s, r) => s + r.count, 0),
        byStatus: reportsByStatus,
      },
      reactions: { total: reactionTotal },
      popularCategories: popularCategories.map((c) => ({
        key: c._id,
        label: CATEGORY_LABELS[c._id] || c._id,
        count: c.count,
      })),
      recentUsers,
      dueSoon,
      generatedAt: new Date().toISOString(),
    },
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/admin/users
// ─────────────────────────────────────────────────────────────
export const listUsers = [
  query('page').optional().isInt({ min: 1 }),
  query('status').optional().isIn([...Object.values(USER_STATUS), 'ALL']),
  query('role').optional().isIn(['USER', 'ADMIN', 'ALL']),
  validate(),
  asyncHandler(async (req, res) => {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);

    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;
    if (req.query.role && req.query.role !== 'ALL') filter.role = req.query.role;
    if (req.query.verified === 'true') filter.isEmailVerified = true;
    if (req.query.verified === 'false') filter.isEmailVerified = false;

    const q = String(req.query.q || '').trim();
    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ name: { $regex: safe, $options: 'i' } }, { email: { $regex: safe, $options: 'i' } }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);

    // Per-page letter stats in a single aggregation (no N+1).
    const stats = await Letter.aggregate([
      { $match: { sender: { $in: users.map((u) => u._id) } } },
      {
        $group: {
          _id: '$sender',
          total: { $sum: 1 },
          scheduled: { $sum: { $cond: [{ $eq: ['$status', 'SCHEDULED'] }, 1, 0] } },
          opened: { $sum: { $cond: [{ $eq: ['$status', 'OPENED'] }, 1, 0] } },
        },
      },
    ]);
    const statsByUser = new Map(stats.map((s) => [s._id.toString(), s]));

    res.json({
      success: true,
      data: users.map((u) =>
        u.toAdminJSON(statsByUser.get(u._id.toString()) || { total: 0, scheduled: 0, opened: 0 }),
      ),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/admin/users/:id — account activity, never any secrets
// ─────────────────────────────────────────────────────────────
export const getUser = [
  param('id').isMongoId().withMessage('Invalid user id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw ApiError.notFound('That account does not exist.', 'NOT_FOUND');

    const [statusBreakdown, recentLetters, reactionCount, reportCount, sessionCount] = await Promise.all([
      Letter.aggregate([
        { $match: { sender: user._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Letter.find({ sender: user._id }).sort({ createdAt: -1 }).limit(10),
      Reaction.countDocuments({ user: user._id }),
      Report.countDocuments({ reporter: user._id }),
      // Count only — never expose token material.
      mongoose.connection.db
        ? mongoose.connection.db.collection('refreshtokens').countDocuments({ user: user._id, revokedAt: null })
        : Promise.resolve(0),
    ]);

    res.json({
      success: true,
      data: {
        user: user.toAdminJSON(
          Object.fromEntries(statusBreakdown.map((r) => [r._id, r.count])),
        ),
        activity: {
          lettersByStatus: Object.fromEntries(statusBreakdown.map((r) => [r._id, r.count])),
          recentLetters: recentLetters.map((l) => ({
            id: l._id.toString(),
            title: l.title,
            status: l.status,
            category: l.category,
            isPublic: l.isPublic,
            isAnonymous: l.isAnonymous,
            createdAt: l.createdAt,
            deliveredAt: l.deliveredAt,
          })),
          reactionsGiven: reactionCount,
          reportsFiled: reportCount,
          activeSessions: sessionCount,
        },
      },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// PATCH /api/admin/users/:id/status — deactivate / reactivate
// ─────────────────────────────────────────────────────────────
export const updateUserStatus = [
  param('id').isMongoId().withMessage('Invalid user id.'),
  body('status').isIn(Object.values(USER_STATUS)).withMessage('Status must be ACTIVE or DEACTIVATED.'),
  body('reason').optional().trim().isLength({ max: 300 }),
  validate(),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw ApiError.notFound('That account does not exist.', 'NOT_FOUND');

    if (user._id.toString() === req.user._id.toString()) {
      throw ApiError.badRequest('You cannot change your own account status.', 'SELF_ACTION');
    }

    const status = req.body.status;
    const reason = cleanLine(req.body.reason || '').slice(0, 300);

    user.status = status;
    if (status === USER_STATUS.DEACTIVATED) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1; // end every session
      await revokeAllSessions(user._id);
    }
    await user.save({ validateBeforeSave: false });

    const action = status === USER_STATUS.ACTIVE ? 'Your account has been reactivated.' : 'Your account has been deactivated.';
    await notify({
      user: user._id,
      type: NOTIFICATION_TYPES.ADMIN_ACTION,
      title: status === USER_STATUS.ACTIVE ? 'Account reactivated' : 'Account deactivated',
      message: reason || action,
    });

    await sendEmail({
      to: user.email,
      ...adminActionTemplate({ name: user.name, action, detail: reason }),
    }).catch((err) => logger.warn('Admin action email failed', { message: err.message }));

    res.json({ success: true, data: { user: user.toAdminJSON(), message: action } });
  }),
];

// ─────────────────────────────────────────────────────────────
// DELETE /api/admin/users/:id — full account removal
// ─────────────────────────────────────────────────────────────
export const deleteUser = [
  param('id').isMongoId().withMessage('Invalid user id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw ApiError.notFound('That account does not exist.', 'NOT_FOUND');
    if (user._id.toString() === req.user._id.toString()) {
      throw ApiError.badRequest('You cannot delete your own account.', 'SELF_ACTION');
    }

    await Promise.all([
      Letter.deleteMany({ sender: user._id }),
      Reaction.deleteMany({ user: user._id }),
      Notification.deleteMany({ user: user._id }),
      Report.deleteMany({ reporter: user._id }),
      mongoose.connection.db
        ? mongoose.connection.db.collection('refreshtokens').deleteMany({ user: user._id })
        : Promise.resolve(),
      user.deleteOne(),
    ]);

    res.json({
      success: true,
      data: { message: `${user.name}’s account and content were removed.` },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/admin/letters
// ─────────────────────────────────────────────────────────────
export const listLetters = [
  query('page').optional().isInt({ min: 1 }),
  validate(),
  asyncHandler(async (req, res) => {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);

    const filter = {};
    const status = String(req.query.status || '').toUpperCase();
    if (Object.values(LETTER_STATUS).includes(status)) filter.status = status;
    if (req.query.visibility === 'public') filter.isPublic = true;
    if (req.query.visibility === 'private') filter.isPublic = false;
    if (req.query.anonymous === 'true') filter.isAnonymous = true;
    if (req.query.moderation && Object.values(MODERATION_STATUS).includes(req.query.moderation)) {
      filter['moderation.status'] = req.query.moderation;
    }
    if (req.query.category) filter.category = req.query.category;

    const q = String(req.query.q || '').trim();
    if (q.length >= 2) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: safe, $options: 'i' };
    }

    const [letters, total] = await Promise.all([
      Letter.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Letter.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: letters.map(adminLetterCard),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/admin/letters/:id — moderation-safe detail
// ─────────────────────────────────────────────────────────────
export const getLetter = [
  param('id').isMongoId().withMessage('Invalid letter id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');

    const author = await User.findById(letter.sender).select('name email status isEmailVerified createdAt');

    // Author identity is shown to moderators only when the Spark is not
    // anonymous; anonymous Sparks stay anonymous even for admins (abuse is
    // handled at content / account level via reports).
    res.json({
      success: true,
      data: {
        letter: {
          ...adminLetterCard(letter),
          content: letter.content,
          signature: letter.signature || '',
          recipientName: letter.recipientName || '',
          recipientEmail: letter.recipientEmail || null,
          moderation: letter.moderation,
          deliveryAttempts: letter.deliveryAttempts,
          updatedAt: letter.updatedAt,
        },
        author: letter.isAnonymous
          ? { redacted: true, note: 'This Spark was published anonymously. Author identity is withheld from moderators.' }
          : author
            ? { id: author._id.toString(), name: author.name, email: author.email, status: author.status, isEmailVerified: author.isEmailVerified, createdAt: author.createdAt }
            : { redacted: true, note: 'Author account no longer exists.' },
        openReports: await Report.find({ reportedLetter: letter._id }).populate('reporter', 'name email').limit(20),
      },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// PATCH /api/admin/letters/:id/moderation
// ─────────────────────────────────────────────────────────────
export const moderateLetter = [
  param('id').isMongoId().withMessage('Invalid letter id.'),
  body('action').isIn(['archive', 'restore', 'remove']).withMessage('Unknown moderation action.'),
  body('reason').optional().trim().isLength({ max: 300 }),
  validate(),
  asyncHandler(async (req, res) => {
    const letter = await Letter.findById(req.params.id);
    if (!letter) throw ApiError.notFound('That Spark does not exist.', 'NOT_FOUND');

    const reason = cleanLine(req.body.reason || '').slice(0, 300);
    const action = req.body.action;

    if (action === 'archive') letter.moderation.status = MODERATION_STATUS.ARCHIVED;
    if (action === 'restore') letter.moderation.status = MODERATION_STATUS.VISIBLE;
    if (action === 'remove') {
      letter.moderation.status = MODERATION_STATUS.REMOVED;
      if ([LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED].includes(letter.status)) {
        letter.status = LETTER_STATUS.ARCHIVED;
      }
    }
    letter.moderation.reason = reason;
    letter.moderation.reviewedBy = req.user._id;
    letter.moderation.reviewedAt = new Date();
    await letter.save({ validateBeforeSave: false });

    const actionText =
      action === 'restore'
        ? 'Your Spark has been restored and is visible again.'
        : action === 'archive'
          ? 'Your Spark has been archived by moderators and is no longer publicly visible.'
          : 'Your Spark was removed by moderators for violating community guidelines.';

    await notify({
      user: letter.sender,
      type: NOTIFICATION_TYPES.ADMIN_ACTION,
      title: 'Moderation update',
      message: reason || actionText,
      link: '/dashboard/sparks',
    });

    res.json({ success: true, data: { letter: adminLetterCard(letter), message: actionText } });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/admin/reports
// ─────────────────────────────────────────────────────────────
export const listReports = [
  query('status').optional().isIn([...Object.values(REPORT_STATUS), 'ALL']),
  validate(),
  asyncHandler(async (req, res) => {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);

    const filter = {};
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('reporter', 'name email')
        .populate('reviewedBy', 'name'),
      Report.countDocuments(filter),
    ]);

    const letters = await Letter.find({ _id: { $in: reports.map((r) => r.reportedLetter) } }).select(
      'title content isAnonymous isPublic status moderation category',
    );
    const letterMap = new Map(letters.map((l) => [l._id.toString(), l]));

    res.json({
      success: true,
      data: reports.map((r) => {
        const letter = letterMap.get(r.reportedLetter.toString());
        return {
          id: r._id.toString(),
          reason: r.reason,
          description: r.description,
          status: r.status,
          actionTaken: r.actionTaken,
          createdAt: r.createdAt,
          reviewedAt: r.reviewedAt,
          reviewedBy: r.reviewedBy?.name || null,
          reporter: r.reporter ? { id: r.reporter._id.toString(), name: r.reporter.name } : null,
          letter: letter
            ? {
                id: letter._id.toString(),
                title: letter.title,
                excerpt: (letter.content || '').slice(0, 220),
                status: letter.status,
                isPublic: letter.isPublic,
                isAnonymous: letter.isAnonymous,
                category: letter.category,
                moderation: letter.moderation?.status || 'VISIBLE',
              }
            : null,
        };
      }),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total },
    });
  }),
];

// ─────────────────────────────────────────────────────────────
// PATCH /api/admin/reports/:id — review / dismiss / action / archive
// ─────────────────────────────────────────────────────────────
export const updateReport = [
  param('id').isMongoId().withMessage('Invalid report id.'),
  body('status').isIn(Object.values(REPORT_STATUS)).withMessage('Unknown report status.'),
  body('actionTaken').optional().trim().isLength({ max: 300 }),
  body('removeContent').optional().isBoolean(),
  validate(),
  asyncHandler(async (req, res) => {
    const report = await Report.findById(req.params.id);
    if (!report) throw ApiError.notFound('That report does not exist.', 'NOT_FOUND');

    report.status = req.body.status;
    report.actionTaken = cleanLine(req.body.actionTaken || '').slice(0, 300);
    report.reviewedBy = req.user._id;
    report.reviewedAt = new Date();
    await report.save({ validateBeforeSave: false });

    if (req.body.removeContent === true) {
      const letter = await Letter.findById(report.reportedLetter);
      if (letter) {
        letter.moderation.status = MODERATION_STATUS.REMOVED;
        letter.moderation.reason = `Report actioned: ${report.reason}`;
        letter.moderation.reviewedBy = req.user._id;
        letter.moderation.reviewedAt = new Date();
        if ([LETTER_STATUS.DELIVERED, LETTER_STATUS.OPENED].includes(letter.status)) {
          letter.status = LETTER_STATUS.ARCHIVED;
        }
        await letter.save({ validateBeforeSave: false });
        await notify({
          user: letter.sender,
          type: NOTIFICATION_TYPES.ADMIN_ACTION,
          title: 'Your Spark was removed',
          message: report.actionTaken || 'A reported Spark violated our community guidelines.',
          link: '/dashboard/sparks',
        });
      }
    }

    res.json({ success: true, data: { id: report._id, status: report.status, actionTaken: report.actionTaken } });
  }),
];

// ─────────────────────────────────────────────────────────────
// GET /api/admin/analytics
// ─────────────────────────────────────────────────────────────
export const analytics = asyncHandler(async (req, res) => {
  const days = Math.min(Number(req.query.days) || 30, 180);
  const since = daysAgo(days);

  const [registrations, lettersCreated, statusMix, categories, reactionMix, anonymousRatio, activeSenders, reactionActivity] =
    await Promise.all([
      User.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Letter.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Letter.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Letter.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Reaction.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Letter.aggregate([
        { $match: { isPublic: true } },
        { $group: { _id: '$isAnonymous', count: { $sum: 1 } } },
      ]),
      Letter.distinct('sender', { createdAt: { $gte: since } }),
      Reaction.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

  const totalSealed = statusMix.reduce((s, r) => s + r.count, 0);
  const byStatus = Object.fromEntries(statusMix.map((r) => [r._id, r.count]));
  const delivered = (byStatus.DELIVERED || 0) + (byStatus.OPENED || 0);
  const sealed = delivered + (byStatus.SCHEDULED || 0);
  const publicCount = anonymousRatio.reduce((s, r) => s + r.count, 0);

  res.json({
    success: true,
    data: {
      range: { days, since: since.toISOString() },
      registrations: registrations.map((r) => ({ date: r._id, value: r.count })),
      lettersCreated: lettersCreated.map((r) => ({ date: r._id, value: r.count })),
      reactionActivity: reactionActivity.map((r) => ({ date: r._id, value: r.count })),
      statusMix: statusMix.map((r) => ({ status: r._id, count: r.count })),
      categories: categories.map((r) => ({ key: r._id, label: CATEGORY_LABELS[r._id] || r._id, count: r.count })),
      reactionMix: reactionMix.map((r) => ({ type: r._id, count: r.count })),
      visibility: {
        public: publicCount,
        anonymous: anonymousRatio.find((r) => r._id === true)?.count || 0,
        signed: anonymousRatio.find((r) => r._id === false)?.count || 0,
      },
      rates: {
        deliveryRate: sealed ? Math.round((delivered / sealed) * 1000) / 10 : null,
        openRate: delivered ? Math.round(((byStatus.OPENED || 0) / delivered) * 1000) / 10 : null,
        totalSealed,
      },
      activeSenders: activeSenders.length,
    },
  });
});

// ─────────────────────────────────────────────────────────────
// GET/PATCH /api/admin/settings
// ─────────────────────────────────────────────────────────────
export const getSettings = asyncHandler(async (_req, res) => {
  const settings = await Settings.getPlatform();
  res.json({
    success: true,
    data: {
      siteName: settings.siteName,
      tagline: settings.tagline,
      schedulerEnabled: settings.schedulerEnabled,
      signupEnabled: settings.signupEnabled,
      publicPublishingEnabled: settings.publicPublishingEnabled,
      reactionsEnabled: settings.reactionsEnabled,
      announcement: settings.announcement,
      maintenanceMode: settings.maintenanceMode,
      updatedAt: settings.updatedAt,
    },
  });
});

export const updateSettings = [
  body('siteName').optional().trim().isLength({ min: 2, max: 60 }),
  body('announcement').optional().trim().isLength({ max: 300 }),
  validate(),
  asyncHandler(async (req, res) => {
    const settings = await Settings.getPlatform();
    const allowed = [
      'siteName',
      'tagline',
      'schedulerEnabled',
      'signupEnabled',
      'publicPublishingEnabled',
      'reactionsEnabled',
      'announcement',
      'maintenanceMode',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) settings[key] = req.body[key];
    }
    await settings.save();
    logger.info('Platform settings updated', { by: req.user.email });
    res.json({ success: true, data: { message: 'Settings saved.', settings } });
  }),
];

export default {
  dashboard,
  listUsers,
  getUser,
  updateUserStatus,
  deleteUser,
  listLetters,
  getLetter,
  moderateLetter,
  listReports,
  updateReport,
  analytics,
  getSettings,
  updateSettings,
};
