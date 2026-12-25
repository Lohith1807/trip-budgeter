import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { Expense } from '../expenses/expense.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { buildBudgetSummary } from '../trips/trip.routes.js';
import { computeTripBalances } from '../splits/split.service.js';
import { formatPaiseDecimal } from '../../utils/money.js';

const router = Router();

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function computeAnalytics(trip) {
  const [expenses, pendingSettlementCount, balanceData] = await Promise.all([
    Expense.find({ tripId: trip._id, status: { $ne: 'REJECTED' } })
      .populate('paidBy', 'name')
      .sort({ expenseDate: 1 })
      .lean(),
    Settlement.countDocuments({ tripId: trip._id, status: { $in: ['PENDING', 'USER_REPORTED'] } }),
    computeTripBalances(trip._id),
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

  const summary = buildBudgetSummary(trip.budgetPaise, spentPaise);
  const thresholds = [75, 90, 100].map((threshold) => ({
    threshold,
    targetPaise: Math.round((trip.budgetPaise * threshold) / 100),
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
        percent: spentPaise > 0 ? Math.round((amountPaise / spentPaise) * 100) : 0,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise),
    daily: [...byDaily.entries()]
      .map(([date, amountPaise]) => ({ date, amountPaise }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    paymentMethods: [...byMethod.entries()]
      .map(([paymentMethod, amountPaise]) => ({
        paymentMethod,
        amountPaise,
        percent: spentPaise > 0 ? Math.round((amountPaise / spentPaise) * 100) : 0,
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
    const expenses = await Expense.find({ tripId: req.trip._id })
      .populate('paidBy', 'name email')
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
