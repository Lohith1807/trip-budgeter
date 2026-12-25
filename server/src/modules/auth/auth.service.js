import bcrypt from 'bcrypt';
import { User } from '../users/user.model.js';
import { signAccessToken } from '../../utils/jwt.js';
import { isEmailLike, normalizePhone } from '../../utils/phone.js';
import { Errors } from '../../utils/response.js';
import { recordAudit } from '../../integrations/audit.js';

const BCRYPT_ROUNDS = 10;

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email || '',
    phone: user.phone || '',
    defaultCurrency: user.defaultCurrency,
    upiHandle: user.upiHandle || '',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function parseOptionalEmail(rawEmail) {
  const trimmed = (rawEmail || '').trim().toLowerCase();
  if (!trimmed) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw Errors.badRequest('Enter a valid email address');
  }
  return trimmed;
}

function parseOptionalPhone(rawPhone) {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return undefined;
  const normalized = normalizePhone(trimmed);
  if (!normalized) {
    throw Errors.badRequest('Enter a valid phone number');
  }
  return normalized;
}

export async function registerUser({ name, email, phone, password, defaultCurrency, upiHandle }) {
  const normalizedEmail = parseOptionalEmail(email);
  const normalizedPhone = parseOptionalPhone(phone);

  if (!normalizedEmail && !normalizedPhone) {
    throw Errors.badRequest('Provide either a phone number or an email');
  }

  if (normalizedEmail) {
    const existingEmail = await User.findOne({ email: normalizedEmail }).lean();
    if (existingEmail) {
      throw Errors.conflict('An account with this email already exists');
    }
  }

  if (normalizedPhone) {
    const existingPhone = await User.findOne({ phone: normalizedPhone }).lean();
    if (existingPhone) {
      throw Errors.conflict('An account with this phone number already exists');
    }
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const doc = {
    name,
    passwordHash,
    defaultCurrency: defaultCurrency || 'INR',
    upiHandle: upiHandle || '',
  };
  if (normalizedEmail) doc.email = normalizedEmail;
  if (normalizedPhone) doc.phone = normalizedPhone;

  const user = await User.create(doc);

  await recordAudit({
    actorUserId: user._id,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: user._id,
  });

  const token = signAccessToken({
    userId: user._id,
    email: user.email || '',
    phone: user.phone || '',
    name: user.name,
  });
  return { token, user: sanitizeUser(user) };
}

export async function loginUser({ identifier, email, phone, password }) {
  const raw = (identifier || email || phone || '').trim();
  let user = null;

  if (isEmailLike(raw)) {
    user = await User.findOne({ email: raw.toLowerCase() }).select('+passwordHash');
  } else {
    const normalizedPhone = normalizePhone(raw);
    if (normalizedPhone) {
      user = await User.findOne({ phone: normalizedPhone }).select('+passwordHash');
    }
  }

  if (!user) {
    throw Errors.unauthorized('Invalid email/phone or password');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email/phone or password');
  }

  const token = signAccessToken({
    userId: user._id,
    email: user.email || '',
    phone: user.phone || '',
    name: user.name,
  });
  return { token, user: sanitizeUser(user) };
}

export async function getMe(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw Errors.notFound('User not found');
  return sanitizeUser(user);
}

export async function updateProfile(userId, updates) {
  const current = await User.findById(userId).lean();
  if (!current) throw Errors.notFound('User not found');

  const $set = {};
  const $unset = {};
  const changedFields = [];

  if (updates.name !== undefined) {
    $set.name = updates.name;
    changedFields.push('name');
  }
  if (updates.defaultCurrency !== undefined) {
    $set.defaultCurrency = updates.defaultCurrency;
    changedFields.push('defaultCurrency');
  }
  if (updates.upiHandle !== undefined) {
    $set.upiHandle = updates.upiHandle;
    changedFields.push('upiHandle');
  }

  let nextEmail = current.email || '';
  if (updates.email !== undefined) {
    const parsedEmail = parseOptionalEmail(updates.email);
    if (parsedEmail) {
      const taken = await User.findOne({ email: parsedEmail, _id: { $ne: userId } }).lean();
      if (taken) throw Errors.conflict('An account with this email already exists');
      $set.email = parsedEmail;
      nextEmail = parsedEmail;
    } else {
      $unset.email = 1;
      nextEmail = '';
    }
    changedFields.push('email');
  }

  let nextPhone = current.phone || '';
  if (updates.phone !== undefined) {
    const parsedPhone = parseOptionalPhone(updates.phone);
    if (parsedPhone) {
      const taken = await User.findOne({ phone: parsedPhone, _id: { $ne: userId } }).lean();
      if (taken) throw Errors.conflict('An account with this phone number already exists');
      $set.phone = parsedPhone;
      nextPhone = parsedPhone;
    } else {
      $unset.phone = 1;
      nextPhone = '';
    }
    changedFields.push('phone');
  }

  if (!nextEmail && !nextPhone) {
    throw Errors.badRequest('Keep at least a phone number or an email on your account');
  }

  const updateOp = {};
  if (Object.keys($set).length) updateOp.$set = $set;
  if (Object.keys($unset).length) updateOp.$unset = $unset;

  const user = await User.findByIdAndUpdate(userId, updateOp, {
    new: true,
    runValidators: true,
  }).lean();

  await recordAudit({
    actorUserId: userId,
    action: 'USER_PROFILE_UPDATED',
    entityType: 'User',
    entityId: userId,
    metadata: { fields: changedFields },
  });

  return sanitizeUser(user);
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw Errors.notFound('User not found');

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  await recordAudit({
    actorUserId: userId,
    action: 'USER_PASSWORD_CHANGED',
    entityType: 'User',
    entityId: userId,
  });

  return { changed: true };
}
