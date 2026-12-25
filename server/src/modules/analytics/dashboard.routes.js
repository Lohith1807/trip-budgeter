import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { asyncHandler, sendSuccess } from '../../utils/response.js';
import { TripMember } from '../members/member.model.js';
import { Trip } from '../trips/trip.model.js';
import { Expense } from '../expenses/expense.model.js';
import { ExpenseSplit } from '../splits/split.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { buildBudgetSummary } from '../trips/trip.routes.js';
import { ROLE_RANK } from '../../utils/constants.js';

const router = Router();

// GET /api/v1/dashboard — aggregated user overview across all trips (stateless)
router.get(
  '/dashboard',
  authenticate,
  asyncHandler(async (req, res) => {
    const memberships = await TripMember.find({ userId: req.user.id })
      .select('tripId role')
      .lean();
    if (memberships.length === 0) {
      return sendSuccess(res, {
        totalTrips: 0,
        activeTrips: 0,
        totalBudgetPaise: 0,
        totalSpentPaise: 0,
        remainingBudgetPaise: 0,
        utilizationPercent: 0,
        warnings: [],
        upcomingTrips: [],
        activeTripCards: [],
        completedTrips: 0,
        trips: [],
        pendingSettlements: [],
        recentTransactions: [],
      });
    }

    const tripIds = memberships.map((m) => m.tripId);
    const roleMap = new Map(memberships.map((m) => [String(m.tripId), m.role]));
    const memberOnlyTripIds = memberships
      .filter((m) => ROLE_RANK[m.role] < ROLE_RANK.ADMIN)
      .map((m) => m.tripId);
    const memberOnlyTripSet = new Set(memberOnlyTripIds.map(String));

    const [trips, spentAgg, memberAgg, candidateExpenses, openSettlements, mySplitIds] =
      await Promise.all([
        Trip.find({ _id: { $in: tripIds } }).sort({ startDate: 1 }).lean(),
        Expense.aggregate([
          { $match: { tripId: { $in: tripIds }, status: { $ne: 'REJECTED' } } },
          { $group: { _id: '$tripId', spentPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        ]),
        TripMember.aggregate([
          { $match: { tripId: { $in: tripIds } } },
          { $group: { _id: '$tripId', count: { $sum: 1 } } },
        ]),
        Expense.find({ tripId: { $in: tripIds } })
          .select('title amountPaise category paymentMethod upiTransactionId status expenseDate tripId paidBy createdBy')
          .populate('paidBy', 'name')
          .populate('tripId', 'name')
          .sort({ expenseDate: -1, createdAt: -1 })
          .limit(32)
          .lean(),
        Settlement.find({
          tripId: { $in: tripIds },
          status: { $in: ['PENDING', 'USER_REPORTED'] },
          $or: [{ fromUserId: req.user.id }, { toUserId: req.user.id }],
        })
          .populate('fromUserId', 'name upiHandle')
          .populate('toUserId', 'name upiHandle')
          .populate('tripId', 'name')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        memberOnlyTripIds.length
          ? ExpenseSplit.find({
              tripId: { $in: memberOnlyTripIds },
              userId: req.user.id,
            })
              .select('expenseId')
              .lean()
          : Promise.resolve([]),
      ]);

    const mySplitIdSet = new Set(mySplitIds.map((s) => String(s.expenseId)));
    const recentExpenses = candidateExpenses
      .filter((e) => {
        const tid = e.tripId ? String(e.tripId._id) : '';
        if (!memberOnlyTripSet.has(tid)) return true;
        const payerId = String(e.paidBy?._id || e.paidBy || '');
        return (
          payerId === req.user.id ||
          String(e.createdBy || '') === req.user.id ||
          mySplitIdSet.has(String(e._id))
        );
      })
      .slice(0, 8);

    const spentMap = new Map(spentAgg.map((s) => [String(s._id), s]));
    const memberMap = new Map(memberAgg.map((m) => [String(m._id), m.count]));

    let activeTrips = 0;
    let totalBudgetPaise = 0;
    let totalSpentPaise = 0;
    const warnings = [];
    const now = new Date();

    const tripCards = trips.map((t) => {
      const id = String(t._id);
      const sp = spentMap.get(id)?.spentPaise || 0;
      const summary = buildBudgetSummary(t.budgetPaise, sp);
      if (t.status === 'ACTIVE') {
        activeTrips++;
        totalBudgetPaise += t.budgetPaise;
        totalSpentPaise += sp;
        if (summary.highestWarning) {
          warnings.push({
            tripId: id,
            tripName: t.name,
            ...summary.highestWarning,
          });
        }
      }
      return {
        id,
        name: t.name,
        currency: t.currency,
        startDate: t.startDate,
        endDate: t.endDate,
        status: t.status,
        role: roleMap.get(id),
        memberCount: memberMap.get(id) || 1,
        ...summary,
      };
    });

    const activeTripCards = tripCards.filter((t) => t.status === 'ACTIVE');
    const upcomingTrips = activeTripCards.filter((t) => new Date(t.endDate) >= now);

    sendSuccess(res, {
      totalTrips: trips.length,
      activeTrips,
      completedTrips: trips.length - activeTrips,
      totalBudgetPaise,
      totalSpentPaise,
      remainingBudgetPaise: totalBudgetPaise - totalSpentPaise,
      utilizationPercent: totalBudgetPaise > 0 ? Math.floor((totalSpentPaise * 100) / totalBudgetPaise) : 0,
      warnings,
      upcomingTrips,
      activeTripCards,
      trips: tripCards,
      pendingSettlements: openSettlements.map((st) => {
        const isPayer = String(st.fromUserId?._id || st.fromUserId) === req.user.id;
        return {
          id: String(st._id),
          tripId: st.tripId ? String(st.tripId._id) : null,
          tripName: st.tripId?.name || '',
          amountPaise: st.amountPaise,
          type: st.type || 'SHOULD_GIVE',
          status: st.status,
          direction: isPayer ? 'YOU_OWE' : 'OWED_TO_YOU',
          fromName: st.fromUserId?.name || 'Member',
          toName: st.toUserId?.name || 'Member',
          counterpartyName: isPayer
            ? st.toUserId?.name || 'Member'
            : st.fromUserId?.name || 'Member',
          counterpartyUpiHandle: isPayer
            ? st.toUserId?.upiHandle || ''
            : st.fromUserId?.upiHandle || '',
          paymentMethod: st.paymentMethod,
          upiTransactionId: st.upiTransactionId || '',
          notes: st.notes || '',
          expenseId: st.expenseId ? String(st.expenseId) : null,
        };
      }),
      recentTransactions: recentExpenses.map((e) => ({
        id: String(e._id),
        title: e.title,
        amountPaise: e.amountPaise,
        category: e.category,
        paymentMethod: e.paymentMethod,
        upiTransactionId: e.upiTransactionId || '',
        status: e.status,
        expenseDate: e.expenseDate,
        tripId: e.tripId ? String(e.tripId._id) : null,
        tripName: e.tripId?.name || '',
        paidByName: e.paidBy?.name || '',
      })),
    });
  })
);

export default router;
