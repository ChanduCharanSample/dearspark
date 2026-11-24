import mongoose from 'mongoose';
import { REACTION_TYPES } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * Reaction — one reaction per person per Spark.
 * The compound unique index is the enforcement point; the controller just
 * turns a duplicate into a friendly 409 / toggle.
 */
const reactionSchema = new Schema(
  {
    letter: { type: Schema.Types.ObjectId, ref: 'Letter', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: Object.values(REACTION_TYPES), required: true },
  },
  { timestamps: true },
);

reactionSchema.index({ letter: 1, user: 1 }, { unique: true });

export const Reaction = model('Reaction', reactionSchema);
export default Reaction;
