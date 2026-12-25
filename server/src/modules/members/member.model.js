import mongoose from 'mongoose';
import { TRIP_ROLES } from '../../utils/constants.js';

const tripMemberSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: Object.values(TRIP_ROLES), required: true, default: TRIP_ROLES.MEMBER },
    personalBudgetPaise: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    joinedAt: { type: Date, default: Date.now },
  },
  {
    collection: 'tripMembers',
    timestamps: true,
    versionKey: false,
  }
);

tripMemberSchema.index({ tripId: 1, userId: 1 }, { unique: true });
tripMemberSchema.index({ userId: 1, tripId: 1, role: 1 });

export const TripMember = mongoose.models.TripMember || mongoose.model('TripMember', tripMemberSchema);
