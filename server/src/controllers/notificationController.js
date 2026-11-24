import { param, query } from 'express-validator';
import { Notification } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';

const view = (n) => ({
  id: n._id.toString(),
  type: n.type,
  title: n.title,
  message: n.message,
  link: n.link || '',
  read: Boolean(n.read),
  metadata: n.metadata && typeof n.metadata === 'object' ? n.metadata : {},
  createdAt: n.createdAt,
});

/** GET /api/notifications */
export const listNotifications = [
  query('unread').optional().isIn(['true', 'false']),
  query('page').optional().isInt({ min: 1 }),
  validate(),
  asyncHandler(async (req, res) => {
    const page = Number(req.query.page) || 1;
    const limit = 20;
    const filter = { user: req.user._id };
    if (req.query.unread === 'true') filter.read = false;

    const [items, total, unread] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);

    res.json({
      success: true,
      data: items.map(view),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total },
      unread,
    });
  }),
];

/** PATCH /api/notifications/read-all */
export const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.json({ success: true, data: { message: 'All caught up.' } });
});

/** PATCH /api/notifications/:id/read */
export const markRead = [
  param('id').isMongoId().withMessage('Invalid notification id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { read: true } },
      { new: true },
    );
    if (!updated) throw ApiError.notFound('That notification no longer exists.', 'NOT_FOUND');
    res.json({ success: true, data: view(updated) });
  }),
];

/** DELETE /api/notifications/:id */
export const removeNotification = [
  param('id').isMongoId().withMessage('Invalid notification id.'),
  validate(),
  asyncHandler(async (req, res) => {
    const removed = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!removed) throw ApiError.notFound('That notification no longer exists.', 'NOT_FOUND');
    res.json({ success: true, data: { message: 'Notification removed.' } });
  }),
];

export default { listNotifications, markRead, markAllRead, removeNotification };
