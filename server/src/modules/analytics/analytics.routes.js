import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { Expense } from '../expenses/expense.model.js';
import { ExpenseSplit } from '../splits/split.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { buildBudgetSummary } from '../trips/trip.routes.js';
import { computeTripBalances } from '../splits/split.service.js';
import { formatPaiseDecimal } from '../../utils/money.js';
import { ROLE_RANK } from '../../utils/constants.js';

const router = Router();

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function computeAnalytics(trip) {
  const expenses = await Expense.find({ tripId: trip._id, status: { $ne: 'REJECTED' } })
    .select('amountPaise category expenseDate paymentMethod paidBy')
    .sort({ expenseDate: 1 })
    .lean();

  const [pendingSettlementCount, balanceData] = await Promise.all([
    Settlement.countDocuments({ tripId: trip._id, status: { $in: ['PENDING', 'USER_REPORTED'] } }),
    computeTripBalances(trip._id, expenses),
  ]);

  const byCategory = new Map();
  const byDaily = new Map();
  const byMethod = new Map();
  let spentPaise = 0;

  for (const e of expenses) {
    spentPaise += e.amountPaise;
    byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amountPaise);
    const dayKey = new Date(e.expenseDate).toISOString().slice(0, 10);
    byDaily.set(dayKey, (byDaily.get(dayKey) || 0) + e.amountPaise);
    byMethod.set(e.paymentMethod, (byMethod.get(e.paymentMethod) || 0) + e.amountPaise);
  }

  const calcSharePercent = (part, total) =>
    total > 0 ? Number((BigInt(part) * 100n + BigInt(total) / 2n) / BigInt(total)) : 0;

  const summary = buildBudgetSummary(trip.budgetPaise, spentPaise);
  const thresholds = [75, 90, 100].map((threshold) => ({
    threshold,
    targetPaise: Number((BigInt(trip.budgetPaise) * BigInt(threshold)) / 100n),
    reached: summary.usagePercent >= threshold,
  }));

  return {
    tripId: String(trip._id),
    tripName: trip.name,
    currency: trip.currency,
    transactionCount: expenses.length,
    pendingSettlementCount,
    ...summary,
    thresholds,
    categories: [...byCategory.entries()]
      .map(([category, amountPaise]) => ({
        category,
        amountPaise,
        percent: calcSharePercent(amountPaise, spentPaise),
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise),
    daily: [...byDaily.entries()]
      .map(([date, amountPaise]) => ({ date, amountPaise }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    paymentMethods: [...byMethod.entries()]
      .map(([paymentMethod, amountPaise]) => ({
        paymentMethod,
        amountPaise,
        percent: calcSharePercent(amountPaise, spentPaise),
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise),
    members: balanceData.balances,
  };
}

router.get(
  '/trips/:tripId/analytics',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    sendSuccess(res, await computeAnalytics(req.trip));
  })
);

router.get(
  '/trips/:tripId/analytics/categories',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const data = await computeAnalytics(req.trip);
    sendSuccess(res, { tripId: data.tripId, categories: data.categories });
  })
);

router.get(
  '/trips/:tripId/analytics/members',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const data = await computeAnalytics(req.trip);
    sendSuccess(res, { tripId: data.tripId, members: data.members });
  })
);

router.get(
  '/trips/:tripId/analytics/daily',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const data = await computeAnalytics(req.trip);
    sendSuccess(res, { tripId: data.tripId, daily: data.daily });
  })
);

router.get(
  '/trips/:tripId/export',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const filter = { tripId: req.trip._id };
    if (ROLE_RANK[req.membership.role] < ROLE_RANK.ADMIN) {
      const sharedIds = await ExpenseSplit.find({
        tripId: req.trip._id,
        userId: req.user.id,
      }).distinct('expenseId');
      filter.$or = [
        { paidBy: req.user.id },
        { createdBy: req.user.id },
        { _id: { $in: sharedIds } },
      ];
    }
    const expenses = await Expense.find(filter)
      .populate('paidBy', 'name')
      .sort({ expenseDate: 1 })
      .lean();

    const header = [
      'Date',
      'Title',
      'Category',
      'Amount (INR)',
      'Amount (Paise)',
      'Payment Method',
      'UPI UTR Ref',
      'Paid By',
      'Split Type',
      'Status',
      'Notes',
    ].join(',');

    const lines = expenses.map((e) =>
      [
        new Date(e.expenseDate).toISOString().slice(0, 10),
        e.title,
        e.category,
        formatPaiseDecimal(e.amountPaise),
        e.amountPaise,
        e.paymentMethod,
        e.upiTransactionId || '',
        e.paidBy?.name || '',
        e.splitType,
        e.status,
        e.notes || '',
      ]
        .map(csvEscape)
        .join(',')
    );

    const csv = [header, ...lines].join('\n');
    const safeName = req.trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-expenses.csv"`);
    res.status(200).send(csv);
  })
);

export default router;
