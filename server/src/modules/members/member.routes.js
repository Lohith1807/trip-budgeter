import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, Errors, sendSuccess } from '../../utils/response.js';
import { TripMember } from './member.model.js';
import { User } from '../users/user.model.js';
import { Expense } from '../expenses/expense.model.js';
import { recordAudit } from '../../integrations/audit.js';
import { parseInrToPaise } from '../../utils/money.js';
import { isEmailLike, normalizePhone } from '../../utils/phone.js';
import { buildBudgetSummary } from '../trips/trip.routes.js';
import { ROLE_RANK, TRIP_ROLES } from '../../utils/constants.js';

const router = Router();

const budgetField = z.union([z.number(), z.string()]).transform((val, ctx) => {
  try {
    const p = parseInrToPaise(val);
    if (p < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Budget cannot be negative' });
      return z.NEVER;
    }
    return p;
  } catch (e) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: e.message });
    return z.NEVER;
  }
});

const inviteSchema = z
  .object({
    contact: z.string().trim().min(3).max(120).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    role: z.enum([TRIP_ROLES.ADMIN, TRIP_ROLES.MEMBER]).optional().default(TRIP_ROLES.MEMBER),
    personalBudgetPaise: z.number().int().min(0).optional(),
    personalBudget: budgetField.optional(),
  })
  .refine((d) => Boolean(d.contact || d.email || d.phone), {
    message: 'Provide a phone number or email',
    path: ['contact'],
  })
  .refine((d) => d.personalBudgetPaise !== undefined || d.personalBudget !== undefined, {
    message: 'Personal budget is required when adding a member',
    path: ['personalBudgetPaise'],
  });

const updateMemberSchema = z.object({
  role: z.enum([TRIP_ROLES.ADMIN, TRIP_ROLES.MEMBER]).optional(),
  personalBudgetPaise: z.number().int().min(0).optional(),
  personalBudget: budgetField.optional(),
});

async function getMemberPersonalSpentPaise(tripId, userId) {
  const agg = await Expense.aggregate([
    {
      $match: {
        tripId: new mongoose.Types.ObjectId(tripId),
        paidBy: new mongoose.Types.ObjectId(userId),
        status: { $ne: 'REJECTED' },
      },
    },
    { $group: { _id: null, spentPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
  ]);
  return { spentPaise: agg[0]?.spentPaise || 0, expenseCount: agg[0]?.count || 0 };
}

// POST /api/v1/trips/:tripId/members — requires personal budget when adding a friend
router.post(
  '/trips/:tripId/members',
  authenticate,
  requireTripRole('ADMIN'),
  validate({ body: inviteSchema }),
  asyncHandler(async (req, res) => {
    const rawContact = (req.body.contact || req.body.email || req.body.phone || '').trim();
    let invitee = null;

    if (isEmailLike(rawContact)) {
      const email = rawContact.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw Errors.badRequest('Enter a valid email address');
      }
      invitee = await User.findOne({ email }).lean();
    } else {
      const normalizedPhone = normalizePhone(rawContact);
      if (!normalizedPhone) {
        throw Errors.badRequest('Enter a valid phone number or email address');
      }
      invitee = await User.findOne({ phone: normalizedPhone }).lean();
    }

    if (!invitee) {
      throw Errors.notFound(
        'No registered user found with that phone number or email. Ask them to register first.'
      );
    }

    const exists = await TripMember.findOne({ tripId: req.trip._id, userId: invitee._id }).lean();
    if (exists) {
      throw Errors.conflict('This user is already a member of the trip');
    }

    const personalBudgetPaise =
      req.body.personalBudgetPaise !== undefined ? req.body.personalBudgetPaise : req.body.personalBudget;

    const member = await TripMember.create({
      tripId: req.trip._id,
      userId: invitee._id,
      role: req.body.role,
      personalBudgetPaise,
    });

    await recordAudit({
      tripId: req.trip._id,
      actorUserId: req.user.id,
      action: 'MEMBER_ADDED',
      entityType: 'TripMember',
      entityId: member._id,
      metadata: { addedUserId: String(invitee._id), role: req.body.role, personalBudgetPaise },
    });

    sendSuccess(
      res,
      {
        member: {
          id: String(member._id),
          tripId: String(member.tripId),
          userId: String(invitee._id),
          name: invitee.name,
          email: invitee.email || '',
          phone: invitee.phone || '',
          upiHandle: invitee.upiHandle || '',
          role: member.role,
          personalBudgetPaise: member.personalBudgetPaise,
          joinedAt: member.joinedAt,
        },
      },
      { status: 201, message: 'Member added with separate personal budget' }
    );
  })
);

/**
 * GET /api/v1/trips/:tripId/members
 * PRIVACY GUARANTEE: Never exposes ANY other member's budget or spending in the list view
 * (not even to OWNER/ADMIN until they explicitly click that friend's overview endpoint).
 * Only the authenticated user's own personal budget summary is returned in `myBudget`.
 */
router.get(
  '/trips/:tripId/members',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const [rows, personalStats] = await Promise.all([
      TripMember.find({ tripId: req.trip._id })
        .populate('userId', 'name email phone upiHandle')
        .sort({ joinedAt: 1 })
        .lean(),
      getMemberPersonalSpentPaise(req.trip._id, req.user.id),
    ]);

    const myRow = rows.find((r) => String(r.userId._id) === req.user.id);
    const myBudget = myRow
      ? {
          userId: req.user.id,
          ...buildBudgetSummary(myRow.personalBudgetPaise || 0, personalStats.spentPaise),
          expenseCount: personalStats.expenseCount,
        }
      : null;

    const isOwner = req.membership.role === TRIP_ROLES.OWNER;
    const isManager = ROLE_RANK[req.membership.role] >= ROLE_RANK.ADMIN;

    const members = rows.map((r) => {
      const isSelf = String(r.userId._id) === req.user.id;
      return {
        id: String(r._id),
        tripId: String(r.tripId),
        userId: String(r.userId._id),
        name: r.userId.name,
        email: r.userId.email || '',
        phone: r.userId.phone || '',
        upiHandle: r.userId.upiHandle || '',
        role: r.role,
        joinedAt: r.joinedAt,
        isSelf,
        permissions: {
          canViewOverview: isManager || isSelf,
          canChangeRole: isOwner && r.role !== TRIP_ROLES.OWNER,
          canRemove:
            isManager &&
            r.role !== TRIP_ROLES.OWNER &&
            (isOwner || r.role === TRIP_ROLES.MEMBER),
        },
      };
    });

    sendSuccess(res, {
      trip: {
        id: String(req.trip._id),
        name: req.trip.name,
        role: req.membership.role,
      },
      members,
      myBudget,
      currentUserRole: req.membership.role,
      permissions: {
        canInvite: isManager,
        canChangeRoles: isOwner,
        canImportContacts: isManager,
      },
    });
  })
);

// GET /api/v1/trips/:tripId/members/contacts — suggest contacts from the user's other trips
router.get(
  '/trips/:tripId/members/contacts',
  authenticate,
  requireTripRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const myTripIds = await TripMember.find({ userId: req.user.id }).distinct('tripId');
    const existingUserIds = await TripMember.find({ tripId: req.trip._id }).distinct('userId');
    const excludedSet = new Set(existingUserIds.map((id) => String(id)));

    const otherMembers = await TripMember.find({ tripId: { $in: myTripIds } })
      .populate('userId', 'name email phone')
      .populate('tripId', 'name startDate')
      .sort({ joinedAt: -1 })
      .lean();

    const byId = new Map();
    for (const row of otherMembers) {
      if (!row.userId) continue;
      const uid = String(row.userId._id);
      if (excludedSet.has(uid)) continue;
      const tripName = row.tripId?.name || '';
      if (!byId.has(uid)) {
        byId.set(uid, {
          userId: uid,
          name: row.userId.name,
          email: row.userId.email || '',
          phone: row.userId.phone || '',
          tripNames: tripName ? [tripName] : [],
        });
      } else if (tripName && !byId.get(uid).tripNames.includes(tripName)) {
        byId.get(uid).tripNames.push(tripName);
      }
    }

    const contacts = Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
    sendSuccess(res, { contacts });
  })
);

/**
 * GET /api/v1/trips/:tripId/members/:userId/overview
 * On-click private drill-down endpoint:
 * - Self can view their own budget & expenses.
 * - OWNER/ADMIN can view a specific friend's budget & expenses when clicking on them.
 * - Regular MEMBER attempting to view another member gets 403 Forbidden.
 */
router.get(
  '/trips/:tripId/members/:userId/overview',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const targetUserId = req.params.userId;
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      throw Errors.badRequest('Invalid user ID');
    }

    const isSelf = targetUserId === req.user.id;
    const isAdmin = ROLE_RANK[req.membership.role] >= ROLE_RANK.ADMIN;
    if (!isSelf && !isAdmin) {
      throw Errors.forbidden("Only the trip ADMIN/OWNER can view another member's budget and expenses");
    }

    const member = await TripMember.findOne({ tripId: req.trip._id, userId: targetUserId })
      .populate('userId', 'name email phone upiHandle')
      .lean();
    if (!member) {
      throw Errors.notFound('Trip member not found');
    }

    const expenses = await Expense.find({
      tripId: req.trip._id,
      paidBy: targetUserId,
    })
      .sort({ expenseDate: -1, createdAt: -1 })
      .lean();

    const spentPaise = expenses
      .filter((e) => e.status !== 'REJECTED')
      .reduce((acc, e) => acc + e.amountPaise, 0);

    sendSuccess(res, {
      member: {
        userId: String(member.userId._id),
        name: member.userId.name,
        email: member.userId.email || '',
        phone: member.userId.phone || '',
        upiHandle: member.userId.upiHandle || '',
        role: member.role,
        isSelf,
      },
      permissions: {
        canEditBudget:
          isAdmin && (req.membership.role === TRIP_ROLES.OWNER || member.role !== TRIP_ROLES.OWNER),
      },
      budget: buildBudgetSummary(member.personalBudgetPaise || 0, spentPaise),
      expenses: expenses.map((e) => ({
        id: String(e._id),
        title: e.title,
        amountPaise: e.amountPaise,
        category: e.category,
        paymentMethod: e.paymentMethod,
        upiTransactionId: e.upiTransactionId || '',
        splitType: e.splitType,
        status: e.status,
        expenseDate: e.expenseDate,
      })),
    });
  })
);

// PATCH /api/v1/trips/:tripId/members/:userId — update role (OWNER) or personal budget (ADMIN/OWNER)
router.patch(
  '/trips/:tripId/members/:userId',
  authenticate,
  requireTripRole('ADMIN'),
  validate({ body: updateMemberSchema }),
  asyncHandler(async (req, res) => {
    const targetUserId = req.params.userId;
    const member = await TripMember.findOne({ tripId: req.trip._id, userId: targetUserId });
    if (!member) throw Errors.notFound('Trip member not found');

    if (req.body.role !== undefined) {
      if (req.membership.role !== 'OWNER') {
        throw Errors.forbidden('Only the trip OWNER can change member roles');
      }
      if (member.role === TRIP_ROLES.OWNER) {
        throw Errors.badRequest('Cannot change the role of the trip OWNER');
      }
      member.role = req.body.role;
    }

    const nextBudgetPaise =
      req.body.personalBudgetPaise !== undefined ? req.body.personalBudgetPaise : req.body.personalBudget;
    if (nextBudgetPaise !== undefined) {
      if (req.membership.role === 'ADMIN' && member.role === 'OWNER') {
        throw Errors.forbidden('Only the trip OWNER can edit their own budget');
      }
      member.personalBudgetPaise = nextBudgetPaise;
    }

    await member.save();

    await recordAudit({
      tripId: req.trip._id,
      actorUserId: req.user.id,
      action: 'MEMBER_UPDATED',
      entityType: 'TripMember',
      entityId: member._id,
      metadata: {
        targetUserId,
        role: req.body.role,
        personalBudgetPaise: nextBudgetPaise,
      },
    });

    sendSuccess(
      res,
      {
        member: {
          userId: targetUserId,
          role: member.role,
          personalBudgetPaise: member.personalBudgetPaise,
        },
      },
      { message: 'Member updated' }
    );
  })
);

// DELETE /api/v1/trips/:tripId/members/:userId
router.delete(
  '/trips/:tripId/members/:userId',
  authenticate,
  requireTripRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const targetUserId = req.params.userId;
    const member = await TripMember.findOne({ tripId: req.trip._id, userId: targetUserId });
    if (!member) throw Errors.notFound('Trip member not found');
    if (member.role === TRIP_ROLES.OWNER) {
      throw Errors.badRequest('Cannot remove the trip OWNER');
    }
    if (req.membership.role === 'ADMIN' && member.role === 'ADMIN') {
      throw Errors.forbidden('Only the trip OWNER can remove another ADMIN');
    }

    await member.deleteOne();
    await recordAudit({
      tripId: req.trip._id,
      actorUserId: req.user.id,
      action: 'MEMBER_REMOVED',
      entityType: 'TripMember',
      entityId: member._id,
      metadata: { removedUserId: targetUserId },
    });

    sendSuccess(res, { removed: true }, { message: 'Member removed' });
  })
);

export default router;
