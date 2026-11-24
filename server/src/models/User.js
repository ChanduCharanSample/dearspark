import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES, USER_STATUS } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * User
 * ────────────────────────────────────────────────────────────────
 * Secrets (passwordHash, raw token digests, tokenVersion) are all
 * `select:false` — they can never leak through a normal query, and every
 * API response goes through `toPublicJSON()`.
 */
const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Please tell us your name.'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please provide a valid email address.'],
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },

    role: { type: String, enum: ROLES, default: 'USER', index: true },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.ACTIVE, index: true },

    isEmailVerified: { type: Boolean, default: false, index: true },

    // ── One-time tokens (stored as SHA-256 digests, never raw) ──
    emailVerification: {
      tokenHash: { type: String, select: false },
      expiresAt: { type: Date, select: false },
    },
    passwordReset: {
      tokenHash: { type: String, select: false },
      expiresAt: { type: Date, select: false },
    },

    /** Bumped on password change / account actions → invalidates all JWTs. */
    tokenVersion: { type: Number, default: 0, select: false },

    // ── Profile ──
    avatar: { type: String, default: '' },
    avatarColor: { type: String, default: 'gold' },
    bio: { type: String, maxlength: 160, default: '' },

    lastLoginAt: { type: Date },

    preferences: {
      emailOnDelivery: { type: Boolean, default: true },
      emailOnOpen: { type: Boolean, default: true },
      emailOnReaction: { type: Boolean, default: true },
      inAppNotifications: { type: Boolean, default: true },
    },
    privacy: {
      allowPublicSparks: { type: Boolean, default: true },
      showSignatureByDefault: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: false },
    toObject: { virtuals: false },
  },
);

/** Virtual id helper. */
userSchema.virtual('id').get(function get() {
  return this._id.toHexString();
});

/** Hash a plaintext password (12 rounds). */
userSchema.statics.hashPassword = async function hashPassword(plain) {
  return bcrypt.hash(plain, 12);
};

/** Compare a plaintext password with the stored hash. */
userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

/**
 * The ONLY shape of a user that ever leaves the API for the account owner.
 * Admin-facing shapes are built separately in the admin controller.
 */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    isEmailVerified: this.isEmailVerified,
    avatar: this.avatar || '',
    avatarColor: this.avatarColor || 'gold',
    bio: this.bio || '',
    preferences: {
      emailOnDelivery: this.preferences?.emailOnDelivery !== false,
      emailOnOpen: this.preferences?.emailOnOpen !== false,
      emailOnReaction: this.preferences?.emailOnReaction !== false,
      inAppNotifications: this.preferences?.inAppNotifications !== false,
    },
    privacy: {
      allowPublicSparks: this.privacy?.allowPublicSparks !== false,
      showSignatureByDefault: this.privacy?.showSignatureByDefault === true,
    },
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
  };
};

/** Compact admin list shape — no secrets, no token material. */
userSchema.methods.toAdminJSON = function toAdminJSON(stats = {}) {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    isEmailVerified: this.isEmailVerified,
    avatar: this.avatar || '',
    avatarColor: this.avatarColor || 'gold',
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
    stats,
  };
};

export const User = model('User', userSchema);
export default User;
