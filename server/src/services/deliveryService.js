import { Letter, User, Notification } from '../models/index.js';
import { env } from '../config/env.js';
import { sendEmail } from './emailService.js';
import { notify } from './sessionService.js';
import {
  sparkDeliveredTemplate,
  sparkArrivedForSelfTemplate,
  sparkPublishedTemplate,
} from '../templates/emailTemplates.js';
import { generateToken, hashToken } from '../utils/tokens.js';
import { DELIVERY_BATCH_SIZE, LETTER_STATUS, NOTIFICATION_TYPES, RECIPIENT_TYPES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

const OPEN_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Link the email in a letter to a registered account, if there is one. */
export async function resolveRecipientUser(letter) {
  if (letter.recipient) return letter.recipient;
  if (!letter.recipientEmail) return null;
  const user = await User.findOne({ email: letter.recipientEmail });
  if (!user) return null;
  letter.recipient = user._id;
  return user;
}

function buildOpenUrl(letterId, rawToken) {
  return `${env.clientUrl}/open/${letterId}?k=${encodeURIComponent(rawToken)}`;
}

/**
 * Deliver exactly one letter.
 *
 * The status flip is a single atomic findOneAndUpdate conditioned on
 * `status:SCHEDULED`. If the scheduler (or a manual trigger, or two app
 * instances) races, exactly one call wins; every other caller gets `null` and
 * does nothing. Emails are sent AFTER the flip, so a crash can never cause a
 * second delivery — worst case a notification is missed, never duplicated.
 *
 * @returns {Promise<boolean>} true if this call performed the delivery
 */
export async function deliverLetter(letterId) {
  const now = new Date();

  const flipped = await Letter.findOneAndUpdate(
    { _id: letterId, status: LETTER_STATUS.SCHEDULED },
    {
      $set: {
        status: LETTER_STATUS.DELIVERED,
        deliveredAt: now,
        sealedAt: now,
      },
      // `$inc` must sit at the TOP level of the update — nested inside `$set`
      // MongoDB rejects it outright, and Mongoose silently drops it.
      $inc: { deliveryAttempts: 1 },
    },
    { new: true },
  );

  if (!flipped) return false; // someone else already delivered it (or it was withdrawn)

  const letter = flipped;
  await deliverSideEffects(letter);
  return true;
}

/** Emails + in-app notifications for a letter that has just become readable. */
export async function deliverSideEffects(letter) {
  try {
    const recipientUser = await resolveRecipientUser(letter);

    // One-time opening link (digest stored, raw value only ever emailed).
    const rawOpen = generateToken();
    letter.openTokenHash = hashToken(rawOpen);
    letter.openTokenExpiresAt = new Date(Date.now() + OPEN_TOKEN_TTL_MS);
    await letter.save({ validateBeforeSave: false });

    const openUrl = buildOpenUrl(letter._id.toString(), rawOpen);
    const sender = await User.findById(letter.sender).catch(() => null);

    if (letter.recipientType === RECIPIENT_TYPES.PUBLIC) {
      await notify({
        user: letter.sender,
        type: NOTIFICATION_TYPES.SPARK_DELIVERED,
        title: 'Your Spark is live ✨',
        message: `“${letter.title}” is now discoverable in Sparks From Somewhere.`,
        link: `/discover`,
      });
      if (sender?.preferences?.emailOnDelivery !== false) {
        await sendEmail({
          to: sender.email,
          ...sparkPublishedTemplate({ letter, openUrl: `${env.clientUrl}/discover` }),
        }).catch((err) => logger.warn('Publish email failed', { message: err.message }));
      }
      return;
    }

    const isForSelf =
      letter.recipientType === RECIPIENT_TYPES.SELF || letter.recipientType === RECIPIENT_TYPES.ANONYMOUS;

    // Dual delivery: PRIVATE_LINK-only Sparks skip in-app notification.
    const deliveryMode = letter.deliveryMode || 'IN_APP';
    const allowInApp = deliveryMode === 'IN_APP' || deliveryMode === 'BOTH';

    if (isForSelf) {
      if (allowInApp) {
        await notify({
          user: letter.sender,
          type: NOTIFICATION_TYPES.SPARK_DELIVERED,
          title: 'Your Spark has arrived ✦',
          message: `The moment you wrote for has come. “${letter.title}” is ready.`,
          link: `/open/${letter._id}`,
        });
      }
      if (sender?.preferences?.emailOnDelivery !== false) {
        await sendEmail({
          to: sender.email,
          ...sparkArrivedForSelfTemplate({ letter, openUrl }),
        }).catch((err) => logger.warn('Arrival email failed', { message: err.message }));
      }
      return;
    }

    // Addressed to a person
    if (recipientUser && allowInApp) {
      await notify({
        user: recipientUser._id,
        type: NOTIFICATION_TYPES.SPARK_RECEIVED,
        title: 'Someone sent you a Spark',
        message: `A letter titled “${letter.title}” is waiting for you.`,
        link: `/open/${letter._id}`,
      });
    }

    if (letter.recipientEmail) {
      await sendEmail({
        to: letter.recipientEmail,
        ...sparkDeliveredTemplate({
          recipientName: letter.recipientName || recipientUser?.name || '',
          letter,
          openUrl,
        }),
      }).catch((err) => logger.warn('Delivery email failed', { message: err.message }));
    }
  } catch (err) {
    logger.error('Delivery side effects failed', { letter: letterIdOf(letter), message: err.message });
  }
}

function letterIdOf(letter) {
  return letter?._id?.toString?.() ?? 'unknown';
}

/**
 * Scheduler sweep — called by node-cron every minute (and once at boot).
 * Safe to run on many instances at once thanks to `deliverLetter`'s atomicity.
 *
 * @returns {number} how many letters were delivered in this pass
 */
export async function processDueLetters({ now = new Date(), limit = DELIVERY_BATCH_SIZE } = {}) {
  const due = await Letter.find({
    status: LETTER_STATUS.SCHEDULED,
    scheduledFor: { $lte: now },
  })
    .sort({ scheduledFor: 1 })
    .limit(limit)
    .select('_id');

  let delivered = 0;
  for (const { _id } of due) {
    try {
      const did = await deliverLetter(_id);
      if (did) delivered += 1;
    } catch (err) {
      logger.error('Delivery failed', { letter: _id.toString(), message: err.message });
    }
  }

  if (delivered > 0) logger.info(`Delivery sweep completed`, { due: due.length, delivered });
  return delivered;
}

/** Queue a notification for the sender when someone opens their Spark. */
export async function notifySenderOfOpen(letter, openerId = null) {
  if (!letter.sender) return;
  const senderId = (letter.sender._id?.toString() ?? letter.sender.toString());
  // Never notify yourself that you opened your own letter.
  if (openerId && openerId.toString() === senderId) return;

  await Notification.create({
    user: letter.sender,
    type: NOTIFICATION_TYPES.SPARK_OPENED,
    title: 'Your Spark was just opened ✨',
    message: `Someone opened “${letter.title}”.`,
    link: `/dashboard/sparks`,
  }).catch(() => null);
}

export default { deliverLetter, deliverSideEffects, processDueLetters, resolveRecipientUser };
