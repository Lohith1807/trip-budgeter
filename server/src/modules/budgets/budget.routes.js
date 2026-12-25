import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { Trip } from '../trips/trip.model.js';
import { Expense } from '../expenses/expense.model.js';
import { buildBudgetSummary } from '../trips/trip.routes.js';
import { recordAudit } from '../../integrations/audit.js';
import { parseInrToPaise } from '../../utils/money.js';

const router = Router();

const budgetSchema = z
  .object({
    budgetPaise: z.number().int().min(0).optional(),
    budget: z.union([z.number(), z.string()]).optional(),
  })
  .refine((d) => d.budgetPaise !== undefined || d.budget !== undefined, {
    message: 'Provide budgetPaise or budget',
  });

async function getSpent(tripId) {
  const agg = await Expense.aggregate([
    { $match: { tripId, status: { $ne: 'REJECTED' } } },
    { $group: { _id: null, spentPaise: { $sum: '$amountPaise' } } },
  ]);
  return agg[0]?.spentPaise || 0;
}

router.get(
  '/trips/:tripId/budget',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const spentPaise = await getSpent(req.trip._id);
    sendSuccess(res, {
      tripId: String(req.trip._id),
      currency: req.trip.currency,
      ...buildBudgetSummary(req.trip.budgetPaise, spentPaise),
    });
  })
);

router.patch(
  '/trips/:tripId/budget',
  authenticate,
  requireTripRole('ADMIN'),
  validate({ body: budgetSchema }),
  asyncHandler(async (req, res) => {
    const budgetPaise =
      req.body.budgetPaise !== undefined ? req.body.budgetPaise : parseInrToPaise(req.body.budget);
    const updated = await Trip.findByIdAndUpdate(
      req.trip._id,
      { $set: { budgetPaise } },
      { new: true }
    ).lean();

    await recordAudit({
      tripId: req.trip._id,
      actorUserId: req.user.id,
      action: 'BUDGET_UPDATED',
      entityType: 'Trip',
      entityId: req.trip._id,
      metadata: { previousBudgetPaise: req.trip.budgetPaise, budgetPaise },
    });

    const spentPaise = await getSpent(req.trip._id);
    sendSuccess(
      res,
      { tripId: String(updated._id), currency: updated.currency, ...buildBudgetSummary(updated.budgetPaise, spentPaise) },
      { message: 'Budget updated' }
    );
  })
);

router.get(
  '/trips/:tripId/budget/summary',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const spentPaise = await getSpent(req.trip._id);
    sendSuccess(res, {
      tripId: String(req.trip._id),
      currency: req.trip.currency,
      ...buildBudgetSummary(req.trip.budgetPaise, spentPaise),
      thresholds: [
        { percent: 75, amountPaise: Math.floor((req.trip.budgetPaise * 75) / 100) },
        { percent: 90, amountPaise: Math.floor((req.trip.budgetPaise * 90) / 100) },
        { percent: 100, amountPaise: req.trip.budgetPaise },
      ],
    });
  })
);

export default router;
