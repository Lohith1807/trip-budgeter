import mongoose from 'mongoose';
import { PAYMENT_METHODS, SETTLEMENT_STATUSES, SUPPORTED_CURRENCIES } from '../../utils/constants.js';

const settlementSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    expenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', default: null, index: true },
    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    currency: { type: String, default: 'INR', enum: SUPPORTED_CURRENCIES },
    type: { type: String, enum: ['SHOULD_GIVE', 'SHOULD_GET'], default: 'SHOULD_GIVE', index: true },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'PhonePe' },
    upiTransactionId: { type: String, default: '', trim: true, maxlength: 64, index: true },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: SETTLEMENT_STATUSES,
      default: 'USER_REPORTED',
      index: true,
    },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    confirmedAt: { type: Date, default: null },
    settledDate: { type: Date, default: Date.now },
  },
  { collection: 'settlements', timestamps: true, versionKey: false }
);

settlementSchema.index({ tripId: 1, createdAt: -1 });
settlementSchema.index({ tripId: 1, status: 1, createdAt: -1 });
settlementSchema.index({ tripId: 1, status: 1, fromUserId: 1, toUserId: 1 });

export const Settlement =
  mongoose.models.Settlement || mongoose.model('Settlement', settlementSchema);
