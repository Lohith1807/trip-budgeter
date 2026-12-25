import mongoose from 'mongoose';

const expenseSplitSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    expenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sharePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    percentBps: { type: Number, default: null, min: 0, max: 10000 },
  },
  { collection: 'expenseSplits', timestamps: true, versionKey: false }
);

expenseSplitSchema.index({ expenseId: 1, userId: 1 }, { unique: true });
expenseSplitSchema.index({ tripId: 1, userId: 1, expenseId: 1 });

export const ExpenseSplit =
  mongoose.models.ExpenseSplit || mongoose.model('ExpenseSplit', expenseSplitSchema);
