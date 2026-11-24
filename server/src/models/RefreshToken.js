import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * RefreshToken — one document per login session ("device").
 *
 * The cookie holds a random 48-byte token; the database only ever holds its
 * SHA-256 digest. Logout / password change revokes the session by deleting
 * the document, and changing a password revokes every session.
 */
const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
    remember: { type: Boolean, default: false },
    /** Snapshot of the user's tokenVersion at login — bumped on password change
     *  to invalidate every session issued before it. */
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL cleanup

export const RefreshToken = model('RefreshToken', refreshTokenSchema);
export default RefreshToken;
