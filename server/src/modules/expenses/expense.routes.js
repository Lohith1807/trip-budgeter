import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { checkIdempotency, saveIdempotency } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { receiptUpload } from '../../middleware/upload.js';
import { asyncHandler, Errors, sendSuccess } from '../../utils/response.js';
import { Expense, Receipt } from './expense.model.js';
import { ExpenseSplit } from '../splits/split.model.js';
import { Settlement } from '../settlements/settlement.model.js';
import { TripMember } from '../members/member.model.js';
import { computeSplits } from '../splits/split.service.js';
import { withTransaction, sessionOpts, createSessionOpts } from '../../config/db.js';
import { env } from '../../config/env.js';
import { recordAudit } from '../../integrations/audit.js';
import { storeReceiptFile } from '../../integrations/storage.js';
import { parseInrToPaise } from '../../utils/money.js';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ROLE_RANK,
  SPLIT_TYPES,
  TRANSACTION_STATUSES,
} from '../../utils/constants.js';

const router = Router();

const customShareSchema = z.object({
  userId: z.string().min(1),
  sharePaise: z.number().int().min(0).optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  percentBps: z.number().int().min(0).max(10000).optional(),
  percent: z.union([z.number(), z.string()]).optional(),
});

const createExpenseSchema = z.object({
  tripId: z.string().min(1),
  title: z.string().trim().min(2).max(140),
  amountPaise: z.number().int().positive().optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  paymentMethod: z.enum(PAYMENT_METHODS),
  upiTransactionId: z.string().trim().max(64).optional().default(''),
  paidBy: z.string().min(1).optional(),
  expenseDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid expenseDate'),
  notes: z.string().trim().max(1000).optional().default(''),
  splitType: z.enum(SPLIT_TYPES).optional().default('EQUAL'),
  participantIds: z.array(z.string()).optional(),
  customShares: z.array(customShareSchema).optional(),
  unpaidUserIds: z.array(z.string()).optional(),
  // Status cannot be auto-VERIFIED via creation payload unless explicitly updated by admin/owner
  status: z.enum(['USER_REPORTED', 'PENDING_VERIFICATION']).optional().default('USER_REPORTED'),
});

const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  amountPaise: z.number().int().positive().optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  upiTransactionId: z.string().trim().max(64).optional(),
  paidBy: z.string().min(1).optional(),
  expenseDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid expenseDate').optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  splitType: z.enum(SPLIT_TYPES).optional(),
  participantIds: z.array(z.string()).optional(),
  customShares: z.array(customShareSchema).optional(),
});

const previewSplitSchema = z.object({
  tripId: z.string().min(1),
  amount: z.union([z.number(), z.string()]).optional(),
  amountPaise: z.number().int().optional(),
  splitType: z.enum(SPLIT_TYPES).optional().default('EQUAL'),
  paidBy: z.string().min(1).optional(),
  participantIds: z.array(z.string()).optional(),
  customShares: z.array(customShareSchema).optional(),
});

function formatPaiseINR(paise) {
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${paise < 0 ? '-' : ''}₹${rupees.toLocaleString('en-IN')}.${rem}`;
}

function serializeExpense(exp, splits = [], receipt = null, viewer = null) {
  let permissions;
  if (viewer) {
    const isCreator = String(exp.createdBy) === String(viewer.userId);
    const isPayer = String(exp.paidBy?._id || exp.paidBy) === String(viewer.userId);
    const isAdmin = ROLE_RANK[viewer.role] >= ROLE_RANK.ADMIN;
    permissions = {
      canEdit: isCreator || isPayer || isAdmin,
      canDelete: isCreator || isAdmin,
      canVerify: isAdmin,
    };
  }
  return {
    id: String(exp._id),
    tripId: String(exp.tripId),
    title: exp.title,
    amountPaise: exp.amountPaise,
    currency: exp.currency,
    category: exp.category,
    paymentMethod: exp.paymentMethod,
    upiTransactionId: exp.upiTransactionId || '',
    paidBy: exp.paidBy && typeof exp.paidBy === 'object' && exp.paidBy._id
      ? { id: String(exp.paidBy._id), name: exp.paidBy.name, email: exp.paidBy.email || '' }
      : String(exp.paidBy),
    createdBy: String(exp.createdBy),
    expenseDate: exp.expenseDate,
    notes: exp.notes || '',
    status: exp.status,
    splitType: exp.splitType,
    receipt: receipt
      ? {
          id: String(receipt._id),
          url: receipt.url,
          mimeType: receipt.mimeType,
          sizeBytes: receipt.sizeBytes,
          originalName: receipt.originalName,
          ocrConfirmedByUser: receipt.ocrConfirmedByUser,
        }
      : null,
    splits: splits.map((s) => ({
      id: String(s._id),
      userId: s.userId && typeof s.userId === 'object' && s.userId._id ? String(s.userId._id) : String(s.userId),
      userName: s.userId && typeof s.userId === 'object' ? s.userId.name : undefined,
      sharePaise: s.sharePaise,
      percentBps: s.percentBps,
    })),
    ...(permissions ? { permissions } : {}),
    createdAt: exp.createdAt,
    updatedAt: exp.updatedAt,
  };
}

// POST /api/v1/expenses/preview-split — stateless split & unpaid preview calculation
router.post(
  '/expenses/preview-split',
  authenticate,
  validate({ body: previewSplitSchema }),
  requireTripRole('MEMBER', (req) => req.body.tripId),
  asyncHandler(async (req, res) => {
    const members = await TripMember.find({ tripId: req.trip._id })
      .populate('userId', 'name')
      .lean();
    const memberIdSet = new Set(members.map((m) => String(m.userId._id)));
    const nameMap = new Map(members.map((m) => [String(m.userId._id), m.userId?.name || 'Member']));

    let amountPaise = null;
    if (req.body.amountPaise !== undefined) {
      amountPaise = req.body.amountPaise;
    } else if (req.body.amount !== undefined && String(req.body.amount).trim() !== '') {
      try {
        amountPaise = parseInrToPaise(req.body.amount);
      } catch {
        amountPaise = null;
      }
    }

    const paidBy =
      req.body.paidBy && memberIdSet.has(String(req.body.paidBy))
        ? String(req.body.paidBy)
        : req.user.id;
    const paidByName = nameMap.get(paidBy) || 'Member';

    if (!amountPaise || amountPaise <= 0) {
      return sendSuccess(res, {
        valid: false,
        amountPaise: 0,
        diffPaise: 0,
        paidBy,
        paidByName,
        message: 'Enter amount above',
        shares: [],
        unpaidCandidates: [],
      });
    }

    const splitType = req.body.splitType || 'EQUAL';
    if (
      (splitType === 'EQUAL' || splitType === 'INDIVIDUAL') &&
      Array.isArray(req.body.participantIds) &&
      req.body.participantIds.length === 0
    ) {
      return sendSuccess(res, {
        valid: false,
        amountPaise,
        diffPaise: amountPaise,
        paidBy,
        paidByName,
        message: 'Select at least one person',
        shares: [],
        unpaidCandidates: [],
      });
    }

    if (splitType === 'CUSTOM_AMOUNT') {
      const ids = [
        ...new Set(
          (req.body.participantIds || []).map(String).filter((id) => memberIdSet.has(id))
        ),
      ];
      const customMap = new Map((req.body.customShares || []).map((cs) => [String(cs.userId), cs]));
      let hasInvalidInput = false;
      const shares = ids.map((uid) => {
        const entry = customMap.get(uid);
        let sharePaise = 0;
        if (entry?.sharePaise !== undefined) {
          sharePaise = entry.sharePaise;
        } else if (entry?.amount !== undefined && String(entry.amount).trim() !== '') {
          try {
            sharePaise = parseInrToPaise(entry.amount);
            if (sharePaise < 0) {
              hasInvalidInput = true;
              sharePaise = 0;
            }
          } catch {
            hasInvalidInput = true;
            sharePaise = 0;
          }
        }
        return { userId: uid, name: nameMap.get(uid) || 'Member', sharePaise, percentBps: null };
      });
      const sumPaise = shares.reduce((acc, s) => acc + s.sharePaise, 0);
      const diffPaise = amountPaise - sumPaise;
      const valid = !hasInvalidInput && shares.length > 0 && diffPaise === 0;
      const message =
        shares.length === 0
          ? 'Select at least one person'
          : hasInvalidInput
            ? 'Enter valid amounts'
            : diffPaise === 0
              ? `Matches ${formatPaiseINR(sumPaise)}`
              : `${formatPaiseINR(Math.abs(diffPaise))} ${diffPaise > 0 ? 'remaining' : 'over'}`;

      const unpaidCandidates = shares
        .filter((s) => s.userId !== paidBy && s.sharePaise > 0)
        .map((s) => ({ ...s, paidByName }));

      return sendSuccess(res, {
        valid,
        amountPaise,
        diffPaise,
        paidBy,
        paidByName,
        message,
        shares,
        unpaidCandidates,
      });
    }

    const computed = computeSplits({
      amountPaise,
      splitType,
      paidBy,
      participantIds: req.body.participantIds,
      customShares: req.body.customShares,
      memberIdSet,
    });

    const shares = computed.map((cs) => ({
      userId: cs.userId,
      name: nameMap.get(cs.userId) || 'Member',
      sharePaise: cs.sharePaise,
      percentBps: cs.percentBps,
    }));

    const unpaidCandidates =
      splitType === 'INDIVIDUAL'
        ? []
        : shares
            .filter((s) => s.userId !== paidBy && s.sharePaise > 0)
            .map((s) => ({ ...s, paidByName }));

    sendSuccess(res, {
      valid: true,
      amountPaise,
      diffPaise: 0,
      paidBy,
      paidByName,
      message: splitType === 'INDIVIDUAL' ? '' : `Divide evenly across ${shares.length}`,
      shares,
      unpaidCandidates,
    });
  })
);

// POST /api/v1/expenses
router.post(
  '/expenses',
  authenticate,
  validate({ body: createExpenseSchema }),
  requireTripRole('MEMBER', (req) => req.body.tripId),
  checkIdempotency('expense:create'),
  asyncHandler(async (req, res) => {
    const amountPaise =
      req.body.amountPaise !== undefined ? req.body.amountPaise : req.body.amount !== undefined ? parseInrToPaise(req.body.amount) : null;
    if (!amountPaise || amountPaise <= 0) {
      throw Errors.unprocessable('Expense amount must be greater than zero');
    }

    const members = await TripMember.find({ tripId: req.trip._id }).lean();
    const memberIdSet = new Set(members.map((m) => String(m.userId)));

    const paidBy = req.body.paidBy ? String(req.body.paidBy) : req.user.id;
    if (!memberIdSet.has(paidBy)) {
      throw Errors.badRequest('paidBy user must be a member of this trip');
    }

    const computedSplits = computeSplits({
      amountPaise,
      splitType: req.body.splitType,
      paidBy,
      participantIds: req.body.participantIds,
      customShares: req.body.customShares,
      memberIdSet,
    });

    // If user entered a UPI UTR reference and didn't specify status, default to USER_REPORTED
    const status = req.body.status || 'USER_REPORTED';

    const payload = await withTransaction(async (session) => {
      const [created] = await Expense.create(
        [
          {
            tripId: req.trip._id,
            title: req.body.title,
            amountPaise,
            currency: req.trip.currency,
            category: req.body.category,
            paymentMethod: req.body.paymentMethod,
            upiTransactionId: req.body.upiTransactionId || '',
            paidBy,
            createdBy: req.user.id,
            expenseDate: new Date(req.body.expenseDate),
            notes: req.body.notes || '',
            status,
            splitType: req.body.splitType,
          },
        ],
        sessionOpts(session)
      );

      const splitDocs = await ExpenseSplit.create(
        computedSplits.map((cs) => ({
          tripId: req.trip._id,
          expenseId: created._id,
          userId: cs.userId,
          sharePaise: cs.sharePaise,
          percentBps: cs.percentBps,
        })),
        createSessionOpts(session)
      );

      // Automatically create pending settlement reminders for participants marked "didn't pay"
      const unpaidSet = new Set((req.body.unpaidUserIds || []).map(String));
      const reminders = computedSplits.filter(
        (cs) => unpaidSet.has(String(cs.userId)) && String(cs.userId) !== String(paidBy) && cs.sharePaise > 0
      );
      if (reminders.length > 0) {
        await Settlement.create(
          reminders.map((cs) => ({
            tripId: req.trip._id,
            expenseId: created._id,
            fromUserId: cs.userId,
            toUserId: paidBy,
            amountPaise: cs.sharePaise,
            currency: req.trip.currency,
            type: 'SHOULD_GIVE',
            paymentMethod: req.body.paymentMethod,
            notes: req.body.title,
            status: 'PENDING',
            recordedBy: req.user.id,
            settledDate: new Date(req.body.expenseDate),
          })),
          createSessionOpts(session)
        );
      }

      await recordAudit(
        {
          tripId: req.trip._id,
          actorUserId: req.user.id,
          action: 'EXPENSE_CREATED',
          entityType: 'Expense',
          entityId: created._id,
          metadata: { amountPaise, splitType: created.splitType, upiTransactionId: created.upiTransactionId },
        },
        session
      );

      const responseBody = {
        success: true,
        message: 'Expense recorded',
        data: {
          expense: serializeExpense(created, splitDocs, null, {
            userId: req.user.id,
            role: req.membership.role,
          }),
        },
      };
      await saveIdempotency(req, 201, responseBody, session);
      return responseBody;
    });

    res.status(201).json(payload);
  })
);

// GET /api/v1/trips/:tripId/expenses
router.get(
  '/trips/:tripId/expenses',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const sortBy = ['expenseDate', 'amountPaise', 'createdAt'].includes(req.query.sortBy)
      ? req.query.sortBy
      : 'expenseDate';
    const order = req.query.order === 'asc' ? 1 : -1;

    const baseFilter = { tripId: req.trip._id };
    // Privacy rule: regular MEMBER only sees expenses they paid/created or are part of (never another friend's private INDIVIDUAL expense)
    if (ROLE_RANK[req.membership.role] < ROLE_RANK.ADMIN) {
      const uidObj = new mongoose.Types.ObjectId(req.user.id);
      const mySplits = await ExpenseSplit.find({ tripId: req.trip._id, userId: uidObj })
        .select('expenseId')
        .lean();
      const sharedIds = mySplits.map((s) => s.expenseId);
      baseFilter.$and = [
        {
          $or: [
            { paidBy: uidObj },
            { createdBy: uidObj },
            { _id: { $in: sharedIds } },
          ],
        },
      ];
    }
    const filter = { ...baseFilter };
    if (baseFilter.$and) filter.$and = [...baseFilter.$and];
    if (req.query.category && EXPENSE_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }
    if (req.query.paymentMethod && PAYMENT_METHODS.includes(req.query.paymentMethod)) {
      filter.paymentMethod = req.query.paymentMethod;
    }
    if (req.query.status && TRANSACTION_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.paidBy && mongoose.Types.ObjectId.isValid(req.query.paidBy)) {
      filter.paidBy = req.query.paidBy;
    }
    if (req.query.search && typeof req.query.search === 'string') {
      const q = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchCond = {
        $or: [
          { title: { $regex: q, $options: 'i' } },
          { upiTransactionId: { $regex: q, $options: 'i' } },
          { notes: { $regex: q, $options: 'i' } },
        ],
      };
      if (filter.$and) filter.$and.push(searchCond);
      else filter.$or = searchCond.$or;
    }
    if (req.query.startDate || req.query.endDate) {
      filter.expenseDate = {};
      if (req.query.startDate) filter.expenseDate.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.expenseDate.$lte = new Date(req.query.endDate);
    }

    const categoryMatch = { ...baseFilter, status: { $ne: 'REJECTED' } };
    const [expenses, total, categoryAgg] = await Promise.all([
      Expense.find(filter)
        .populate('paidBy', 'name email')
        .populate('receiptId')
        .sort({ [sortBy]: order, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Expense.countDocuments(filter),
      Expense.aggregate([
        { $match: categoryMatch },
        { $group: { _id: '$category', amountPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        { $sort: { amountPaise: -1 } },
      ]),
    ]);

    const totalSpentPaise = categoryAgg.reduce((sum, row) => sum + (row.amountPaise || 0), 0);
    const categoryTotals = categoryAgg.map((row) => ({
      category: row._id,
      amountPaise: row.amountPaise,
      count: row.count,
      percent:
        totalSpentPaise > 0
          ? Number((BigInt(row.amountPaise) * 100n + BigInt(totalSpentPaise) / 2n) / BigInt(totalSpentPaise))
          : 0,
    }));

    const splits = await ExpenseSplit.find({
      expenseId: { $in: expenses.map((e) => e._id) },
    })
      .populate('userId', 'name')
      .lean();

    const splitMap = new Map();
    for (const s of splits) {
      const k = String(s.expenseId);
      if (!splitMap.has(k)) splitMap.set(k, []);
      splitMap.get(k).push(s);
    }

    sendSuccess(
      res,
      {
        trip: {
          id: String(req.trip._id),
          name: req.trip.name,
          currency: req.trip.currency,
          role: req.membership.role,
        },
        totalSpentPaise,
        categoryTotals,
        expenses: expenses.map((e) =>
          serializeExpense(e, splitMap.get(String(e._id)) || [], e.receiptId || null, {
            userId: req.user.id,
            role: req.membership.role,
          })
        ),
      },
      {
        meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      }
    );
  })
);

async function loadAuthorizedExpense(req) {
  const { expenseId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(expenseId)) throw Errors.badRequest('Invalid expense ID');
  const expense = await Expense.findById(expenseId).populate('paidBy', 'name email').populate('receiptId');
  if (!expense) throw Errors.notFound('Expense not found');
  const membership = await TripMember.findOne({ tripId: expense.tripId, userId: req.user.id }).lean();
  if (!membership) throw Errors.forbidden('You do not have access to this expense');
  // Privacy rule: regular MEMBER cannot inspect another friend's private expense unless part of its split
  if (ROLE_RANK[membership.role] < ROLE_RANK.ADMIN) {
    const isOwner =
      String(expense.paidBy._id || expense.paidBy) === req.user.id ||
      String(expense.createdBy) === req.user.id;
    if (!isOwner) {
      const inSplit = await ExpenseSplit.exists({ expenseId: expense._id, userId: req.user.id });
      if (!inSplit) {
        throw Errors.forbidden('This expense belongs to another member');
      }
    }
  }
  return { expense, membership };
}

// GET /api/v1/expenses/:expenseId
router.get(
  '/expenses/:expenseId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { expense, membership } = await loadAuthorizedExpense(req);
    const splits = await ExpenseSplit.find({ expenseId: expense._id }).populate('userId', 'name').lean();
    sendSuccess(res, {
      expense: serializeExpense(expense, splits, expense.receiptId || null, {
        userId: req.user.id,
        role: membership.role,
      }),
    });
  })
);

// PATCH /api/v1/expenses/:expenseId
router.patch(
  '/expenses/:expenseId',
  authenticate,
  validate({ body: updateExpenseSchema }),
  asyncHandler(async (req, res) => {
    const { expense, membership } = await loadAuthorizedExpense(req);
    const isCreatorOrPayer =
      String(expense.createdBy) === req.user.id || String(expense.paidBy._id || expense.paidBy) === req.user.id;
    const isAdmin = ROLE_RANK[membership.role] >= ROLE_RANK.ADMIN;

    if (!isCreatorOrPayer && !isAdmin) {
      throw Errors.forbidden('Only the expense creator, payer, or trip ADMIN/OWNER can edit this expense');
    }

    // Only ADMIN/OWNER can mark an expense VERIFIED or REJECTED
    if (req.body.status && ['VERIFIED', 'REJECTED'].includes(req.body.status) && !isAdmin) {
      throw Errors.forbidden('Only a trip ADMIN or OWNER can verify or reject expenses');
    }

    const updated = await withTransaction(async (session) => {
      const nextAmountPaise =
        req.body.amountPaise !== undefined
          ? req.body.amountPaise
          : req.body.amount !== undefined
            ? parseInrToPaise(req.body.amount)
            : expense.amountPaise;
      const nextSplitType = req.body.splitType || expense.splitType;
      const nextPaidBy = req.body.paidBy ? String(req.body.paidBy) : String(expense.paidBy._id || expense.paidBy);

      const shouldResplit =
        req.body.amountPaise !== undefined ||
        req.body.amount !== undefined ||
        req.body.splitType !== undefined ||
        req.body.participantIds !== undefined ||
        req.body.customShares !== undefined ||
        req.body.paidBy !== undefined;

      let splitDocs;
      if (shouldResplit) {
        const members = await TripMember.find({ tripId: expense.tripId }).lean();
        const memberIdSet = new Set(members.map((m) => String(m.userId)));
        if (!memberIdSet.has(nextPaidBy)) throw Errors.badRequest('paidBy user must be a trip member');

        let participantIds = req.body.participantIds;
        if (!participantIds && nextSplitType === 'EQUAL') {
          const prev = await ExpenseSplit.find({ expenseId: expense._id }).lean();
          participantIds = prev.map((p) => String(p.userId));
        }

        const newSplits = computeSplits({
          amountPaise: nextAmountPaise,
          splitType: nextSplitType,
          paidBy: nextPaidBy,
          participantIds,
          customShares: req.body.customShares,
          memberIdSet,
        });

        await ExpenseSplit.deleteMany({ expenseId: expense._id }, sessionOpts(session));
        splitDocs = await ExpenseSplit.create(
          newSplits.map((cs) => ({
            tripId: expense.tripId,
            expenseId: expense._id,
            userId: cs.userId,
            sharePaise: cs.sharePaise,
            percentBps: cs.percentBps,
          })),
          createSessionOpts(session)
        );
      } else {
        splitDocs = await ExpenseSplit.find({ expenseId: expense._id }, null, sessionOpts(session)).lean();
      }

      if (req.body.title !== undefined) expense.title = req.body.title;
      expense.amountPaise = nextAmountPaise;
      if (req.body.category !== undefined) expense.category = req.body.category;
      if (req.body.paymentMethod !== undefined) expense.paymentMethod = req.body.paymentMethod;
      if (req.body.upiTransactionId !== undefined) expense.upiTransactionId = req.body.upiTransactionId;
      expense.paidBy = nextPaidBy;
      if (req.body.expenseDate !== undefined) expense.expenseDate = new Date(req.body.expenseDate);
      if (req.body.notes !== undefined) expense.notes = req.body.notes;
      if (req.body.status !== undefined) expense.status = req.body.status;
      expense.splitType = nextSplitType;
      await expense.save(sessionOpts(session));

      await recordAudit(
        {
          tripId: expense.tripId,
          actorUserId: req.user.id,
          action: 'EXPENSE_UPDATED',
          entityType: 'Expense',
          entityId: expense._id,
          metadata: { amountPaise: nextAmountPaise, status: expense.status, resplit: shouldResplit },
        },
        session
      );

      return serializeExpense(expense, splitDocs, expense.receiptId || null, {
        userId: req.user.id,
        role: membership.role,
      });
    });

    sendSuccess(res, { expense: updated }, { message: 'Expense updated' });
  })
);

// DELETE /api/v1/expenses/:expenseId
router.delete(
  '/expenses/:expenseId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { expense, membership } = await loadAuthorizedExpense(req);
    const isCreator = String(expense.createdBy) === req.user.id;
    const isAdmin = ROLE_RANK[membership.role] >= ROLE_RANK.ADMIN;
    if (!isCreator && !isAdmin) {
      throw Errors.forbidden('Only the creator or trip ADMIN/OWNER can delete this expense');
    }

    await withTransaction(async (session) => {
      await ExpenseSplit.deleteMany({ expenseId: expense._id }, sessionOpts(session));
      await Receipt.deleteMany({ expenseId: expense._id }, sessionOpts(session));
      await Settlement.deleteMany(
        { expenseId: expense._id, status: { $ne: 'COMPLETED' } },
        sessionOpts(session)
      );
      await Expense.deleteOne({ _id: expense._id }, sessionOpts(session));
      await recordAudit(
        {
          tripId: expense.tripId,
          actorUserId: req.user.id,
          action: 'EXPENSE_DELETED',
          entityType: 'Expense',
          entityId: expense._id,
          metadata: { title: expense.title, amountPaise: expense.amountPaise },
        },
        session
      );
    });

    sendSuccess(res, { deleted: true }, { message: 'Expense deleted' });
  })
);

// POST /api/v1/expenses/:expenseId/receipt
router.post(
  '/expenses/:expenseId/receipt',
  authenticate,
  receiptUpload.single('receipt'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw Errors.badRequest('Attach a receipt image or PDF under field "receipt"');
    const { expense } = await loadAuthorizedExpense(req);
    const stored = await storeReceiptFile(req.file);

    const receiptId = new mongoose.Types.ObjectId();
    const url = stored.provider === 'mongodb' ? `/api/v1/receipts/${receiptId}` : stored.url;

    const receipt = await Receipt.create({
      _id: receiptId,
      tripId: expense.tripId,
      expenseId: expense._id,
      uploadedBy: req.user.id,
      ...stored,
      url,
      ocrConfirmedByUser: req.body?.ocrConfirmedByUser === 'true',
    });

    const previousReceiptId = expense.receiptId;
    expense.receiptId = receipt._id;
    await expense.save();

    if (previousReceiptId) {
      await Receipt.deleteOne({ _id: previousReceiptId }).catch(() => {});
    }

    await recordAudit({
      tripId: expense.tripId,
      actorUserId: req.user.id,
      action: 'RECEIPT_UPLOADED',
      entityType: 'Receipt',
      entityId: receipt._id,
      metadata: { expenseId: String(expense._id), provider: stored.provider, sizeBytes: stored.sizeBytes },
    });

    sendSuccess(
      res,
      {
        receipt: {
          id: String(receipt._id),
          url: receipt.url,
          mimeType: receipt.mimeType,
          sizeBytes: receipt.sizeBytes,
          originalName: receipt.originalName,
          provider: receipt.provider,
        },
      },
      { status: 201, message: 'Receipt compressed and uploaded' }
    );
  })
);

// GET /api/v1/receipts/:receiptId — authenticated stream of MongoDB/local stored receipts
router.get(
  '/receipts/:receiptId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { receiptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(receiptId)) {
      throw Errors.badRequest('Invalid receipt ID');
    }

    const receipt = await Receipt.findById(receiptId).select('+data').lean();
    if (!receipt) throw Errors.notFound('Receipt not found');

    const membership = await TripMember.findOne({
      tripId: receipt.tripId,
      userId: req.user.id,
    }).lean();
    if (!membership) throw Errors.forbidden('You do not have access to this receipt');

    // Enforce individual expense privacy rule for regular members
    if (ROLE_RANK[membership.role] < ROLE_RANK.ADMIN) {
      const expense = await Expense.findById(receipt.expenseId).select('paidBy createdBy').lean();
      const isCreatorOrPayer =
        expense &&
        (String(expense.paidBy) === req.user.id || String(expense.createdBy) === req.user.id);
      if (!isCreatorOrPayer) {
        const split = await ExpenseSplit.findOne({
          expenseId: receipt.expenseId,
          userId: req.user.id,
        }).lean();
        if (!split) throw Errors.forbidden('You do not have access to this receipt');
      }
    }

    if (receipt.provider === 'mongodb' && receipt.data) {
      const buf = Buffer.isBuffer(receipt.data)
        ? receipt.data
        : Buffer.from(receipt.data.buffer || receipt.data);
      res.setHeader('Content-Type', receipt.mimeType || 'image/webp');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('Content-Disposition', 'inline');
      return res.send(buf);
    }

    if (receipt.provider === 'local' && receipt.storageKey) {
      const filePath = path.resolve(env.UPLOAD_DIR, path.basename(receipt.storageKey));
      const buf = await fs.readFile(filePath);
      res.setHeader('Content-Type', receipt.mimeType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.send(buf);
    }

    if (receipt.url && /^https?:\/\//i.test(receipt.url)) {
      return res.redirect(receipt.url);
    }

    throw Errors.notFound('Receipt file data is unavailable');
  })
);

export default router;
