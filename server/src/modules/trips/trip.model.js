import mongoose from 'mongoose';
import { TRIP_STATUSES, SUPPORTED_CURRENCIES } from '../../utils/constants.js';

const tripSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    currency: { type: String, default: 'INR', enum: SUPPORTED_CURRENCIES },
    budgetPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: Object.values(TRIP_STATUSES), default: TRIP_STATUSES.ACTIVE, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  {
    collection: 'trips',
    timestamps: true,
    versionKey: false,
  }
);

tripSchema.index({ ownerId: 1, status: 1, startDate: -1 });

export const Trip = mongoose.models.Trip || mongoose.model('Trip', tripSchema);
