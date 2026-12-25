import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true, index: true },
    phone: { type: String, unique: true, sparse: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    defaultCurrency: { type: String, default: 'INR', uppercase: true, enum: ['INR'] },
    upiHandle: { type: String, default: '', trim: true, maxlength: 100 },
  },
  {
    collection: 'users',
    timestamps: true,
    versionKey: false,
  }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
