import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, Errors, sendSuccess } from '../../utils/response.js';
import { Expense } from '../expenses/expense.model.js';
import { TripMember } from '../members/member.model.js';
import { ExpenseSplit } from './split.model.js';
import { computeSplits, computeTripBalances } from './split.service.js';
import { withTransaction, sessionOpts, createSessionOpts } from '../../config/db.js';
import { recordAudit } from '../../integrations/audit.js';
import { ROLE_RANK, SPLIT_TYPES } from '../../utils/constants.js';

const router = Router();

const updateSplitSchema = z.object({
  splitType: z.enum(SPLIT_TYPES),
  participantIds: z.array(z.string()).optional(),
  customShares: z
    .array(
      z.object({
        userId: z.string().min(1),
        sharePaise: z.number().int().min(0).optional(),
        amount: z.union([z.number(), z.string()]).optional(),
        percentBps: z.number().int().min(0).max(10000).optional(),
        percent: z.union([z.number(), z.string()]).optional(),
      })
    )
    .optional(),
});

// POST /api/v1/expenses/:expenseId/splits
router.post(
  '/expenses/:expenseId/splits',
  authenticate,
  validate({ body: updateSplitSchema }),
  asyncHandler(async (req, res) => {
    const { expenseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(expenseId)) throw Errors.badRequest('Invalid expense ID');

    const expense = await Expense.findById(expenseId);
    if (!expense) throw Errors.notFound('Expense not found');

    const membership = await TripMember.findOne({ tripId: expense.tripId, userId: req.user.id }).lean();
    if (!membership) throw Errors.forbidden('You are not a member of this trip');

    const isCreatorOrPayer =
      String(expense.createdBy) === req.user.id || String(expense.paidBy) === req.user.id;
    const isAdmin = ROLE_RANK[membership.role] >= ROLE_RANK.ADMIN;
    if (!isCreatorOrPayer && !isAdmin) {
      throw Errors.forbidden('Only the expense creator, payer, or trip ADMIN/OWNER can update splits');
    }

    const members = await TripMember.find({ tripId: expense.tripId }).lean();
    const memberIdSet = new Set(members.map((m) => String(m.userId)));

    const computed = computeSplits({
      amountPaise: expense.amountPaise,
      splitType: req.body.splitType,
      paidBy: String(expense.paidBy),
      participantIds: req.body.participantIds,
      customShares: req.body.customShares,
      memberIdSet,
    });

    const splitDocs = await withTransaction(async (session) => {
      await ExpenseSplit.deleteMany({ expenseId: expense._id }, sessionOpts(session));
      const docs = await ExpenseSplit.create(
        computed.map((cs) => ({
          tripId: expense.tripId,
          expenseId: expense._id,
          userId: cs.userId,
          sharePaise: cs.sharePaise,
          percentBps: cs.percentBps,
        })),
        createSessionOpts(session)
      );
      expense.splitType = req.body.splitType;
      await expense.save(sessionOpts(session));

      await recordAudit(
        {
          tripId: expense.tripId,
          actorUserId: req.user.id,
          action: 'EXPENSE_SPLIT_UPDATED',
          entityType: 'Expense',
          entityId: expense._id,
          metadata: { splitType: req.body.splitType, participantCount: docs.length },
        },
        session
      );
      return docs;
    });

    sendSuccess(
      res,
      {
        expenseId: String(expense._id),
        splitType: expense.splitType,
        amountPaise: expense.amountPaise,
        splits: splitDocs.map((s) => ({
          id: String(s._id),
          userId: String(s.userId),
          sharePaise: s.sharePaise,
          percentBps: s.percentBps,
        })),
      },
      { message: 'Splits saved' }
    );
  })
);

// GET /api/v1/trips/:tripId/balances
router.get(
  '/trips/:tripId/balances',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const result = await computeTripBalances(req.trip._id);
    sendSuccess(res, {
      tripId: String(req.trip._id),
      currency: req.trip.currency,
      ...result,
    });
  })
);

export default router;
