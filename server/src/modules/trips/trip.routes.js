import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { Trip } from './trip.model.js';
import { TripMember } from '../members/member.model.js';
import { Expense, Receipt } from '../expenses/expense.model.js';
import { ExpenseSplit } from '../splits/split.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { withTransaction, sessionOpts } from '../../config/db.js';
import { recordAudit } from '../../integrations/audit.js';
import { calcUsagePercent, parseInrToPaise } from '../../utils/money.js';
import { BUDGET_THRESHOLDS, ROLE_RANK, TRIP_ROLES, TRIP_STATUSES } from '../../utils/constants.js';

const router = Router();

const amountField = z.union([z.number(), z.string()]).transform((val, ctx) => {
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

const createTripSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).optional().default(''),
  currency: z.enum(['INR']).optional().default('INR'),
  budget: amountField.optional(),
  budgetPaise: z.number().int().min(0).optional(),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date'),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end date'),
});

const updateTripSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(400).optional(),
  budget: amountField.optional(),
  budgetPaise: z.number().int().min(0).optional(),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date').optional(),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end date').optional(),
  status: z.enum([TRIP_STATUSES.ACTIVE, TRIP_STATUSES.COMPLETED]).optional(),
});

export function buildBudgetSummary(budgetPaise, spentPaise) {
  const remainingPaise = budgetPaise - spentPaise;
  const usagePercent = calcUsagePercent(spentPaise, budgetPaise);
  const warnings = BUDGET_THRESHOLDS.filter((t) => usagePercent >= t).map((t) => ({
    threshold: t,
    level: t === 100 ? 'EXCEEDED' : t === 90 ? 'CRITICAL' : 'WARNING',
    message: `Trip has reached ${usagePercent}% of budget (${t}% threshold).`,
  }));
  return {
    budgetPaise,
    spentPaise,
    remainingPaise,
    usagePercent,
    warnings,
    highestWarning: warnings.length ? warnings[warnings.length - 1] : null,
  };
}

function buildTripPermissions(role) {
  const isOwner = role === TRIP_ROLES.OWNER;
  const isManager = role === TRIP_ROLES.OWNER || role === TRIP_ROLES.ADMIN;
  return {
    canEditTrip: isManager,
    canEditBudget: isManager,
    canCompleteTrip: isOwner,
    canDeleteTrip: isOwner,
    canManageMembers: isManager,
    canVerifyExpenses: isManager,
    canRecordSettlement: Boolean(role),
  };
}

function serializeTrip(trip, extras = {}) {
  const permissions = extras.role ? buildTripPermissions(extras.role) : undefined;
  return {
    id: String(trip._id),
    name: trip.name,
    description: trip.description || '',
    currency: trip.currency,
    budgetPaise: trip.budgetPaise,
    startDate: trip.startDate,
    endDate: trip.endDate,
    status: trip.status,
    ownerId: String(trip.ownerId),
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
    ...(permissions ? { permissions } : {}),
    ...extras,
  };
}

// POST /api/v1/trips
router.post(
  '/',
  authenticate,
  validate({ body: createTripSchema }),
  asyncHandler(async (req, res) => {
    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    if (endDate < startDate) {
      return res.status(422).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'End date must be on or after start date',
      });
    }
    const budgetPaise = req.body.budgetPaise ?? req.body.budget ?? 0;

    const trip = await withTransaction(async (session) => {
      const [created] = await Trip.create(
        [
          {
            name: req.body.name,
            description: req.body.description,
            currency: req.body.currency,
            budgetPaise,
            startDate,
            endDate,
            status: TRIP_STATUSES.ACTIVE,
            ownerId: req.user.id,
          },
        ],
        sessionOpts(session)
      );

      await TripMember.create(
        [
          {
            tripId: created._id,
            userId: req.user.id,
            role: TRIP_ROLES.OWNER,
            personalBudgetPaise: budgetPaise,
          },
        ],
        sessionOpts(session)
      );

      await recordAudit(
        {
          tripId: created._id,
          actorUserId: req.user.id,
          action: 'TRIP_CREATED',
          entityType: 'Trip',
          entityId: created._id,
          metadata: { name: created.name, budgetPaise },
        },
        session
      );

      return created;
    });

    sendSuccess(
      res,
      { trip: serializeTrip(trip, { role: TRIP_ROLES.OWNER, memberCount: 1, ...buildBudgetSummary(trip.budgetPaise, 0) }) },
      { status: 201, message: 'Trip created' }
    );
  })
);

// GET /api/v1/trips
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const statusFilter = req.query.status;
    const memberships = await TripMember.find({ userId: req.user.id }).lean();
    const roleMap = new Map(memberships.map((m) => [String(m.tripId), m.role]));
    const tripIds = memberships.map((m) => m.tripId);

    const query = { _id: { $in: tripIds } };
    if (statusFilter && ['ACTIVE', 'COMPLETED'].includes(statusFilter)) {
      query.status = statusFilter;
    }

    const trips = await Trip.find(query).sort({ startDate: -1 }).lean();

    const [spentAgg, memberAgg] = await Promise.all([
      Expense.aggregate([
        { $match: { tripId: { $in: trips.map((t) => t._id) }, status: { $ne: 'REJECTED' } } },
        { $group: { _id: '$tripId', spentPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
      ]),
      TripMember.aggregate([
        { $match: { tripId: { $in: trips.map((t) => t._id) } } },
        { $group: { _id: '$tripId', count: { $sum: 1 } } },
      ]),
    ]);

    const spentMap = new Map(spentAgg.map((s) => [String(s._id), s]));
    const memberCountMap = new Map(memberAgg.map((m) => [String(m._id), m.count]));

    const result = trips.map((t) => {
      const id = String(t._id);
      const sp = spentMap.get(id) || { spentPaise: 0, expenseCount: 0 };
      return serializeTrip(t, {
        role: roleMap.get(id),
        memberCount: memberCountMap.get(id) || 1,
        expenseCount: sp.expenseCount,
        ...buildBudgetSummary(t.budgetPaise, sp.spentPaise),
      });
    });

    sendSuccess(res, { trips: result });
  })
);

// GET /api/v1/trips/:tripId
router.get(
  '/:tripId',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const [spentAgg, memberCount] = await Promise.all([
      Expense.aggregate([
        { $match: { tripId: req.trip._id, status: { $ne: 'REJECTED' } } },
        { $group: { _id: null, spentPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
      ]),
      TripMember.countDocuments({ tripId: req.trip._id }),
    ]);
    const spentPaise = spentAgg[0]?.spentPaise || 0;
    const expenseCount = spentAgg[0]?.expenseCount || 0;
    sendSuccess(res, {
      trip: serializeTrip(req.trip, {
        role: req.membership.role,
        memberCount,
        expenseCount,
        ...buildBudgetSummary(req.trip.budgetPaise, spentPaise),
      }),
    });
  })
);

// PATCH /api/v1/trips/:tripId
router.patch(
  '/:tripId',
  authenticate,
  requireTripRole('ADMIN'),
  validate({ body: updateTripSchema }),
  asyncHandler(async (req, res) => {
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.startDate !== undefined) updates.startDate = new Date(req.body.startDate);
    if (req.body.endDate !== undefined) updates.endDate = new Date(req.body.endDate);
    if (req.body.budgetPaise !== undefined || req.body.budget !== undefined) {
      if (req.membership.role !== 'OWNER' && req.membership.role !== 'ADMIN') {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Forbidden' });
      }
      updates.budgetPaise = req.body.budgetPaise ?? req.body.budget;
    }
    if (req.body.status !== undefined) {
      if (req.membership.role !== 'OWNER') {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'Only the trip OWNER can mark a trip completed or active',
        });
      }
      updates.status = req.body.status;
    }

    const updated = await Trip.findByIdAndUpdate(req.trip._id, { $set: updates }, { new: true }).lean();
    await recordAudit({
      tripId: req.trip._id,
      actorUserId: req.user.id,
      action: 'TRIP_UPDATED',
      entityType: 'Trip',
      entityId: req.trip._id,
      metadata: { fields: Object.keys(updates) },
    });

    sendSuccess(res, { trip: serializeTrip(updated, { role: req.membership.role }) }, { message: 'Trip updated' });
  })
);

// DELETE /api/v1/trips/:tripId (OWNER permanently deletes trip and its related records)
router.delete(
  '/:tripId',
  authenticate,
  requireTripRole('OWNER'),
  asyncHandler(async (req, res) => {
    const tripId = req.trip._id;
    const tripName = req.trip.name;

    await withTransaction(async (session) => {
      await ExpenseSplit.deleteMany({ tripId }, sessionOpts(session));
      await Receipt.deleteMany({ tripId }, sessionOpts(session));
      await Expense.deleteMany({ tripId }, sessionOpts(session));
      await Settlement.deleteMany({ tripId }, sessionOpts(session));
      await TripMember.deleteMany({ tripId }, sessionOpts(session));
      await Trip.deleteOne({ _id: tripId }, sessionOpts(session));
      await recordAudit(
        {
          tripId: null,
          actorUserId: req.user.id,
          action: 'TRIP_DELETED',
          entityType: 'Trip',
          entityId: tripId,
          metadata: { name: tripName },
        },
        session
      );
    });

    sendSuccess(res, { deleted: true }, { message: 'Trip deleted permanently' });
  })
);

// GET /api/v1/trips/:tripId/summary
router.get(
  '/:tripId/summary',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const isAdmin = ROLE_RANK[req.membership.role] >= ROLE_RANK.ADMIN;

    const [activeExpenses, memberCount, pendingSettlementCount, candidateRecent, mySplitDocs] =
      await Promise.all([
        Expense.find({ tripId: req.trip._id, status: { $ne: 'REJECTED' } })
          .select('amountPaise expenseDate')
          .lean(),
        TripMember.countDocuments({ tripId: req.trip._id }),
        Settlement.countDocuments({
          tripId: req.trip._id,
          status: { $in: ['PENDING', 'USER_REPORTED'] },
        }),
        Expense.find({ tripId: req.trip._id })
          .select('title amountPaise category paymentMethod upiTransactionId status splitType expenseDate paidBy createdBy')
          .populate('paidBy', 'name')
          .sort({ expenseDate: -1, createdAt: -1 })
          .limit(isAdmin ? 5 : 25)
          .lean(),
        isAdmin
          ? Promise.resolve([])
          : ExpenseSplit.find({ tripId: req.trip._id, userId: req.user.id })
              .select('expenseId')
              .lean(),
      ]);

    let spentPaise = 0;
    const byDaily = new Map();
    for (const e of activeExpenses) {
      spentPaise += e.amountPaise;
      const dayKey = new Date(e.expenseDate).toISOString().slice(0, 10);
      byDaily.set(dayKey, (byDaily.get(dayKey) || 0) + e.amountPaise);
    }

    const mySplitIdSet = new Set(mySplitDocs.map((s) => String(s.expenseId)));
    const recentExpenses = isAdmin
      ? candidateRecent
      : candidateRecent
          .filter(
            (e) =>
              String(e.paidBy?._id || e.paidBy || '') === req.user.id ||
              String(e.createdBy || '') === req.user.id ||
              mySplitIdSet.has(String(e._id))
          )
          .slice(0, 5);

    sendSuccess(res, {
      trip: serializeTrip(req.trip, { role: req.membership.role }),
      memberCount,
      transactionCount: activeExpenses.length,
      pendingSettlementCount,
      ...buildBudgetSummary(req.trip.budgetPaise, spentPaise),
      daily: [...byDaily.entries()]
        .map(([date, amountPaise]) => ({ date, amountPaise }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      recentExpenses: recentExpenses.map((e) => ({
        id: String(e._id),
        title: e.title,
        amountPaise: e.amountPaise,
        category: e.category,
        paymentMethod: e.paymentMethod,
        upiTransactionId: e.upiTransactionId || '',
        status: e.status,
        splitType: e.splitType,
        expenseDate: e.expenseDate,
        paidBy: e.paidBy ? { id: String(e.paidBy._id), name: e.paidBy.name } : null,
      })),
    });
  })
);

export default router;
