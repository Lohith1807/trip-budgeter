import mongoose from 'mongoose';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  SPLIT_TYPES,
  SUPPORTED_CURRENCIES,
  TRANSACTION_STATUSES,
} from '../../utils/constants.js';

const receiptSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    expenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', required: true, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: ['mongodb', 'local', 'cloudinary', 's3'], default: 'mongodb' },
    storageKey: { type: String, required: true },
    url: { type: String, default: '' },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    originalName: { type: String, default: '' },
    data: { type: Buffer, select: false },
    ocrDraft: { type: mongoose.Schema.Types.Mixed, default: null },
    ocrConfirmedByUser: { type: Boolean, default: false },
  },
  { collection: 'receipts', timestamps: true, versionKey: false }
);

export const Receipt = mongoose.models.Receipt || mongoose.model('Receipt', receiptSchema);

const expenseSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 140 },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    currency: { type: String, default: 'INR', enum: SUPPORTED_CURRENCIES },
    category: { type: String, required: true, enum: EXPENSE_CATEGORIES, index: true },
    paymentMethod: { type: String, required: true, enum: PAYMENT_METHODS },
    upiTransactionId: { type: String, default: '', trim: true, maxlength: 64, index: true },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expenseDate: { type: Date, required: true, index: true },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: TRANSACTION_STATUSES,
      default: 'USER_REPORTED',
      index: true,
    },
    splitType: { type: String, enum: SPLIT_TYPES, default: 'EQUAL' },
    receiptId: { type: mongoose.Schema.Types.ObjectId, ref: 'Receipt', default: null },
  },
  { collection: 'expenses', timestamps: true, versionKey: false }
);

expenseSchema.index({ tripId: 1, expenseDate: -1, createdAt: -1 });
expenseSchema.index({ tripId: 1, status: 1, amountPaise: 1 });
expenseSchema.index({ tripId: 1, paidBy: 1, status: 1, amountPaise: 1 });
expenseSchema.index({ tripId: 1, upiTransactionId: 1 }, { sparse: true });

export const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema);
