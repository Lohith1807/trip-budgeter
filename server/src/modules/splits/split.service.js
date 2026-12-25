import { splitEqualPaise, splitByBpsPaise, parsePercentToBps, parseInrToPaise } from '../../utils/money.js';
import { Errors } from '../../utils/response.js';
import { Expense } from '../expenses/expense.model.js';
import { ExpenseSplit } from './split.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { TripMember } from '../members/member.model.js';

/**
 * Computes validated integer-paise participant shares guaranteeing EXACT conservation:
 * sum(sharePaise) === amountPaise.
 */
export function computeSplits({ amountPaise, splitType, paidBy, participantIds, customShares, memberIdSet }) {
  const ensureMember = (uid) => {
    if (!memberIdSet.has(String(uid))) {
      throw Errors.badRequest(`User ${uid} is not a member of this trip`);
    }
  };

  if (splitType === 'INDIVIDUAL') {
    const target = participantIds && participantIds.length === 1 ? String(participantIds[0]) : String(paidBy);
    ensureMember(target);
    return [{ userId: target, sharePaise: amountPaise, percentBps: 10000 }];
  }

  if (splitType === 'EQUAL') {
    const ids = [...new Set((participantIds && participantIds.length ? participantIds : [...memberIdSet]).map(String))];
    if (!ids.length) throw Errors.badRequest('Select at least one participant for EQUAL split');
    ids.forEach(ensureMember);
    const shares = splitEqualPaise(amountPaise, ids.length);
    return ids.map((userId, idx) => ({ userId, sharePaise: shares[idx], percentBps: null }));
  }

  if (splitType === 'CUSTOM_AMOUNT') {
    if (!Array.isArray(customShares) || !customShares.length) {
      throw Errors.badRequest('Provide customShares for CUSTOM_AMOUNT split');
    }
    const seen = new Set();
    const rows = customShares.map((cs) => {
      const uid = String(cs.userId);
      ensureMember(uid);
      if (seen.has(uid)) throw Errors.badRequest('Duplicate participant in customShares');
      seen.add(uid);
      const sharePaise = cs.sharePaise !== undefined ? cs.sharePaise : parseInrToPaise(cs.amount);
      if (!Number.isSafeInteger(sharePaise) || sharePaise < 0) {
        throw Errors.badRequest('Each participant share must be a non-negative integer in paise');
      }
      return { userId: uid, sharePaise, percentBps: null };
    });
    const total = rows.reduce((acc, r) => acc + r.sharePaise, 0);
    if (total !== amountPaise) {
      throw Errors.unprocessable(
        `Custom split shares (${total} paise) must equal the expense amount (${amountPaise} paise) exactly.`
      );
    }
    return rows;
  }

  if (splitType === 'CUSTOM_PERCENT') {
    if (!Array.isArray(customShares) || !customShares.length) {
      throw Errors.badRequest('Provide customShares with percentages for CUSTOM_PERCENT split');
    }
    const seen = new Set();
    const ids = [];
    const bpsList = [];
    for (const cs of customShares) {
      const uid = String(cs.userId);
      ensureMember(uid);
      if (seen.has(uid)) throw Errors.badRequest('Duplicate participant in customShares');
      seen.add(uid);
      const bps = cs.percentBps !== undefined ? cs.percentBps : parsePercentToBps(cs.percent);
      if (!Number.isInteger(bps) || bps < 0 || bps > 10000) {
        throw Errors.badRequest('Percentage must be between 0 and 100');
      }
      ids.push(uid);
      bpsList.push(bps);
    }
    let shares;
    try {
      shares = splitByBpsPaise(amountPaise, bpsList);
    } catch (err) {
      throw Errors.unprocessable(err.message);
    }
    return ids.map((userId, idx) => ({ userId, sharePaise: shares[idx], percentBps: bpsList[idx] }));
  }

  throw Errors.badRequest(`Unsupported splitType: ${splitType}`);
}

/**
 * Computes exact trip balances on the server from persisted Expense, ExpenseSplit, and COMPLETED Settlement records.
 * Uses integer paise exclusively. Guarantees sum(netPaise) === 0.
 */
export async function computeTripBalances(tripId, preloadedExpenses = null) {
  const [members, expenses, splits, completedSettlements] = await Promise.all([
    TripMember.find({ tripId }).populate('userId', 'name email upiHandle').lean(),
    preloadedExpenses
      ? Promise.resolve(preloadedExpenses)
      : Expense.find({ tripId, status: { $ne: 'REJECTED' } })
          .select('amountPaise paidBy')
          .lean(),
    ExpenseSplit.find({ tripId }).select('expenseId userId sharePaise').lean(),
    Settlement.find({ tripId, status: 'COMPLETED' })
      .select('fromUserId toUserId amountPaise')
      .lean(),
  ]);

  const validExpenseIds = new Set(expenses.map((e) => String(e._id)));
  const ledger = new Map();

  for (const m of members) {
    const uid = String(m.userId._id);
    ledger.set(uid, {
      userId: uid,
      name: m.userId.name,
      email: m.userId.email || '',
      upiHandle: m.userId.upiHandle || '',
      role: m.role,
      paidPaise: 0,
      sharePaise: 0,
      settledPaidPaise: 0,
      settledReceivedPaise: 0,
      netPaise: 0,
    });
  }

  const ensureEntry = (uid) => {
    const key = String(uid);
    if (!ledger.has(key)) {
      ledger.set(key, {
        userId: key,
        name: 'Former Member',
        email: '',
        upiHandle: '',
        role: 'MEMBER',
        paidPaise: 0,
        sharePaise: 0,
        settledPaidPaise: 0,
        settledReceivedPaise: 0,
        netPaise: 0,
      });
    }
    return ledger.get(key);
  };

  let totalSpentPaise = 0;
  for (const exp of expenses) {
    totalSpentPaise += exp.amountPaise;
    ensureEntry(exp.paidBy).paidPaise += exp.amountPaise;
  }

  for (const sp of splits) {
    if (!validExpenseIds.has(String(sp.expenseId))) continue;
    ensureEntry(sp.userId).sharePaise += sp.sharePaise;
  }

  for (const st of completedSettlements) {
    ensureEntry(st.fromUserId).settledPaidPaise += st.amountPaise;
    ensureEntry(st.toUserId).settledReceivedPaise += st.amountPaise;
  }

  const balances = [...ledger.values()].map((row) => {
    const netPaise = row.paidPaise - row.sharePaise + row.settledPaidPaise - row.settledReceivedPaise;
    return { ...row, netPaise };
  });

  // Deterministic greedy debt simplification (minimum transfers)
  const debtors = balances
    .filter((b) => b.netPaise < 0)
    .map((b) => ({ userId: b.userId, name: b.name, amountPaise: -b.netPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const creditors = balances
    .filter((b) => b.netPaise > 0)
    .map((b) => ({ userId: b.userId, name: b.name, amountPaise: b.netPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const transferPaise = Math.min(d.amountPaise, c.amountPaise);
    if (transferPaise > 0) {
      transfers.push({
        fromUserId: d.userId,
        fromName: d.name,
        toUserId: c.userId,
        toName: c.name,
        amountPaise: transferPaise,
      });
    }
    d.amountPaise -= transferPaise;
    c.amountPaise -= transferPaise;
    if (d.amountPaise === 0) i++;
    if (c.amountPaise === 0) j++;
  }

  return {
    totalSpentPaise,
    balances,
    transfers,
    conservationCheckPaise: balances.reduce((acc, b) => acc + b.netPaise, 0),
  };
}
