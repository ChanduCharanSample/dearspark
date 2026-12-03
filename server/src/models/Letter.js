import mongoose from 'mongoose';
import {
  CATEGORIES,
  DELIVERY_TYPES,
  LETTER_STATUS,
  MODERATION_STATUS,
  RECIPIENT_TYPES,
} from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * Letter — the heart of DearSpark.
 *
 * Lifecycle (controlled exclusively by the backend):
 *
 *   DRAFT ──seal──▶ SCHEDULED ──scheduler──▶ DELIVERED ──recipient──▶ OPENED
 *     │                 │                        │
 *     └──delete         └──delete                └──moderation──▶ ARCHIVED / REMOVED
 *
 * Duplicate delivery is impossible by construction: the scheduler flips the
 * status with an atomic findOneAndUpdate filtered on `status:SCHEDULED`, so a
 * second run can never match the same document again.
 */
const letterSchema = new Schema(
  {
    // ── Who wrote it (never exposed publicly) ──
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // ── Who it is for ──
    recipient: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    recipientEmail: { type: String, default: null, lowercase: true, trim: true, index: true },
    recipientName: { type: String, default: '', trim: true, maxlength: 120 },
    recipientType: {
      type: String,
      enum: Object.values(RECIPIENT_TYPES),
      required: true,
      index: true,
    },

    // ── The words ──
    title: { type: String, default: '', trim: true, maxlength: 200 },
    content: { type: String, default: '', maxlength: 20_000 },
    signature: { type: String, default: '', trim: true, maxlength: 200 },
    category: { type: String, enum: CATEGORIES, default: 'CUSTOM', index: true },

    // ── Time ──
    deliveryType: { type: String, enum: Object.values(DELIVERY_TYPES), default: DELIVERY_TYPES.SCHEDULED },
    scheduledFor: { type: Date, default: null, index: true },
    sealedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null, index: true },
    openedAt: { type: Date, default: null },

    status: { type: String, enum: Object.values(LETTER_STATUS), default: LETTER_STATUS.DRAFT, index: true },

    // ── Visibility & privacy ──
    isAnonymous: { type: Boolean, default: false, index: true },
    isPublic: { type: Boolean, default: false, index: true },

    // ── One-time opening link sent in the delivery email (hashed) ──
    openTokenHash: { type: String, select: false },
    openTokenExpiresAt: { type: Date, select: false },

    // ── Dual delivery (orthogonal to WHEN + recipientType) ──
    //   IN_APP       → only a registered recipient's inbox
    //   PRIVATE_LINK → only an unlisted shareable link (no account needed)
    //   BOTH         → in-app inbox AND private link; ONE letter, ONE delivery
    deliveryMode: {
      type: String,
      enum: ['IN_APP', 'PRIVATE_LINK', 'BOTH'],
      default: 'IN_APP',
      index: true,
    },
    // Secure private link. Raw token is returned ONCE at sealing; only a
    // SHA-256 digest is stored. Revocation keeps the digest + flags it.
    shareTokenHash: { type: String, select: false, default: null },
    shareTokenRevoked: { type: Boolean, default: false },
    shareTokenCreatedAt: { type: Date, default: null },
    shareTokenExpiresAt: { type: Date, select: false, default: null },
    /** Whether a private link currently exists (the digest itself stays hidden). */
    hasShareLink: { type: Boolean, default: false },

    // ── Engagement (public sparks) ──
    reactionCounts: {
      type: Map,
      of: Number,
      default: () => ({}),
    },
    reactionTotal: { type: Number, default: 0, index: true },
    viewCount: { type: Number, default: 0 },

    // ── Moderation ──
    moderation: {
      status: { type: String, enum: Object.values(MODERATION_STATUS), default: MODERATION_STATUS.VISIBLE },
      reason: { type: String, default: '' },
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
    },

    /** Set once the delivery job has attempted work (belt & braces vs duplicates). */
    deliveryAttempts: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: false },
    toObject: { virtuals: false },
  },
);

letterSchema.virtual('id').get(function get() {
  return this._id.toHexString();
});

// ── Indexes tuned for the queries we actually run ──
// Scheduler sweep: due, scheduled letters.
letterSchema.index({ status: 1, scheduledFor: 1 });
// Inbox: my received letters, newest first.
letterSchema.index({ recipientEmail: 1, status: 1, deliveredAt: -1 });
// Sent box.
letterSchema.index({ sender: 1, status: 1, createdAt: -1 });
// Private-link lookup + revocation. Hashed token only; never the raw value.
letterSchema.index({ shareTokenHash: 1 }, { sparse: true });
// Discover feed.
letterSchema.index({ isPublic: 1, 'moderation.status': 1, deliveredAt: -1 });
letterSchema.index({ isPublic: 1, category: 1, 'moderation.status': 1 });
// Title search.
letterSchema.index({ title: 'text', content: 'text' }, { weights: { title: 4, content: 1 }, name: 'letter_text' });

/** True when the letter's words may be shown to a recipient. */
letterSchema.methods.isReadableByRecipient = function isReadableByRecipient() {
  return this.status === LETTER_STATUS.DELIVERED || this.status === LETTER_STATUS.OPENED;
};

export const Letter = model('Letter', letterSchema);
export default Letter;
