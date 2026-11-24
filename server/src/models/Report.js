import mongoose from 'mongoose';
import { REPORT_REASONS, REPORT_STATUS } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * Report — user flagging of public Sparks.
 * One open report per person per letter keeps brigading useless.
 */
const reportSchema = new Schema(
  {
    reportedLetter: { type: Schema.Types.ObjectId, ref: 'Letter', required: true, index: true },
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    description: { type: String, default: '', maxlength: 1000 },
    status: {
      type: String,
      enum: Object.values(REPORT_STATUS),
      default: REPORT_STATUS.PENDING,
      index: true,
    },
    actionTaken: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

reportSchema.index({ reportedLetter: 1, reporter: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

reportSchema.virtual('id').get(function get() {
  return this._id.toHexString();
});

export const Report = model('Report', reportSchema);
export default Report;
