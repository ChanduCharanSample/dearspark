import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Platform settings — a single document the admin control centre can edit.
 * Secrets are never stored here.
 */
const settingsSchema = new Schema(
  {
    key: { type: String, default: 'platform', unique: true },
    siteName: { type: String, default: 'DearSpark' },
    tagline: { type: String, default: 'Some words are too important for today.' },
    schedulerEnabled: { type: Boolean, default: true },
    signupEnabled: { type: Boolean, default: true },
    publicPublishingEnabled: { type: Boolean, default: true },
    reactionsEnabled: { type: Boolean, default: true },
    announcement: { type: String, default: '', maxlength: 300 },
    maintenanceMode: { type: Boolean, default: false },
  },
  { timestamps: true },
);

settingsSchema.statics.getPlatform = async function getPlatform() {
  const existing = await this.findOne({ key: 'platform' });
  if (existing) return existing;
  return this.create({ key: 'platform' });
};

export const Settings = model('Settings', settingsSchema);
export default Settings;
