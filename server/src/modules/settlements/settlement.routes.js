import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { requireTripRole } from '../../middleware/authorize.js';
import { checkIdempotency, saveIdempotency } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, Errors, sendSuccess } from '../../utils/response.js';
import { Settlement } from './settlement.model.js';
import { TripMember } from '../members/member.model.js';
import { withTransaction, sessionOpts } from '../../config/db.js';
import { recordAudit } from '../../integrations/audit.js';
import { parseInrToPaise } from '../../utils/money.js';
import { PAYMENT_METHODS, ROLE_RANK } from '../../utils/constants.js';

const router = Router();

const createSettlementSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  type: z.enum(['SHOULD_GIVE', 'SHOULD_GET']).optional().default('SHOULD_GIVE'),
  amountPaise: z.number().int().positive().optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('PhonePe'),
  upiTransactionId: z.string().trim().max(64).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  settledDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date').optional(),
});

const updateStatusSchema = z.object({
  action: z.enum(['CONFIRM', 'REJECT', 'MARK_PAID']),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  upiTransactionId: z.string().trim().max(64).optional(),
  notes: z.string().trim().max(500).optional(),
});

function serializeSettlement(st) {
  const userRef = (u) =>
    u && typeof u === 'object' && u._id
      ? {
          id: String(u._id),
          name: u.name,
          email: u.email || '',
          phone: u.phone || '',
          upiHandle: u.upiHandle || '',
        }
      : u
        ? { id: String(u) }
        : null;
  return {
    id: String(st._id),
    tripId: String(st.tripId),
    fromUser: userRef(st.fromUserId),
    toUser: userRef(st.toUserId),
    amountPaise: st.amountPaise,
    currency: st.currency,
    type: st.type || 'SHOULD_GIVE',
    paymentMethod: st.paymentMethod,
    upiTransactionId: st.upiTransactionId || '',
    notes: st.notes || '',
    status: st.status,
    recordedBy: String(st.recordedBy),
    confirmedBy: st.confirmedBy ? String(st.confirmedBy) : null,
    confirmedAt: st.confirmedAt,
    settledDate: st.settledDate,
    createdAt: st.createdAt,
    updatedAt: st.updatedAt,
  };
}

// GET /api/v1/trips/:tripId/settlements
router.get(
  '/trips/:tripId/settlements',
  authenticate,
  requireTripRole('MEMBER'),
  asyncHandler(async (req, res) => {
    const filter = { tripId: req.trip._id };
    if (req.query.status) filter.status = req.query.status;
    const rows = await Settlement.find(filter)
      .populate('fromUserId', 'name email phone upiHandle')
      .populate('toUserId', 'name email phone upiHandle')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, { settlements: rows.map(serializeSettlement) });
  })
);

// POST /api/v1/trips/:tripId/settlements
// IMPORTANT: Never auto-marks COMPLETED even if a UPI transaction ID is supplied.
router.post(
  '/trips/:tripId/settlements',
  authenticate,
  requireTripRole('MEMBER'),
  validate({ body: createSettlementSchema }),
  checkIdempotency('settlement:create'),
  asyncHandler(async (req, res) => {
    const { fromUserId, toUserId } = req.body;
    if (fromUserId === toUserId) {
      throw Errors.badRequest('Payer and receiver must be different users');
    }

    const amountPaise =
      req.body.amountPaise !== undefined
        ? req.body.amountPaise
        : req.body.amount !== undefined
          ? parseInrToPaise(req.body.amount)
          : null;
    if (!amountPaise || amountPaise <= 0) {
      throw Errors.unprocessable('Settlement amount must be greater than zero');
    }

    const members = await TripMember.find({
      tripId: req.trip._id,
      userId: { $in: [fromUserId, toUserId] },
    }).lean();
    if (members.length !== 2) {
      throw Errors.badRequest('Both payer and receiver must be active members of this trip');
    }

    const responseBody = await withTransaction(async (session) => {
      const [created] = await Settlement.create(
        [
          {
            tripId: req.trip._id,
            fromUserId,
            toUserId,
            amountPaise,
            currency: req.trip.currency,
            type: req.body.type,
            paymentMethod: req.body.paymentMethod,
            upiTransactionId: req.body.upiTransactionId || '',
            notes: req.body.notes || '',
            // Always starts as USER_REPORTED (awaiting explicit receiver confirmation)
            status: 'USER_REPORTED',
            recordedBy: req.user.id,
            settledDate: req.body.settledDate ? new Date(req.body.settledDate) : new Date(),
          },
        ],
        sessionOpts(session)
      );

      await recordAudit(
        {
          tripId: req.trip._id,
          actorUserId: req.user.id,
          action: 'SETTLEMENT_RECORDED',
          entityType: 'Settlement',
          entityId: created._id,
          metadata: { fromUserId, toUserId, amountPaise, upiTransactionId: created.upiTransactionId },
        },
        session
      );

      const populated = await Settlement.findById(created._id, null, sessionOpts(session))
        .populate('fromUserId', 'name email')
        .populate('toUserId', 'name email')
        .lean();

      const body = {
        success: true,
        message: 'Repayment recorded as USER_REPORTED. Receiver must confirm receipt to complete.',
        data: { settlement: serializeSettlement(populated) },
      };
      await saveIdempotency(req, 201, body, session);
      return body;
    });

    res.status(201).json(responseBody);
  })
);

// GET /api/v1/settlements/:settlementId
router.get(
  '/settlements/:settlementId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { settlementId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(settlementId)) throw Errors.badRequest('Invalid settlement ID');
    const st = await Settlement.findById(settlementId)
      .populate('fromUserId', 'name email phone upiHandle')
      .populate('toUserId', 'name email phone upiHandle')
      .lean();
    if (!st) throw Errors.notFound('Settlement not found');
    const member = await TripMember.findOne({ tripId: st.tripId, userId: req.user.id }).lean();
    if (!member) throw Errors.forbidden('You do not have access to this settlement');
    sendSuccess(res, { settlement: serializeSettlement(st) });
  })
);

// PATCH /api/v1/settlements/:settlementId
// - MARK_PAID: payer reports payment (Cash, PhonePe, etc.); never auto-completes
// - CONFIRM / REJECT: receiver or trip OWNER confirms/rejects receipt
router.patch(
  '/settlements/:settlementId',
  authenticate,
  validate({ body: updateStatusSchema }),
  asyncHandler(async (req, res) => {
    const { settlementId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(settlementId)) throw Errors.badRequest('Invalid settlement ID');
    const st = await Settlement.findById(settlementId);
    if (!st) throw Errors.notFound('Settlement not found');
    const member = await TripMember.findOne({ tripId: st.tripId, userId: req.user.id }).lean();
    if (!member) throw Errors.forbidden('You are not a member of this trip');

    if (st.status === 'COMPLETED') {
      throw Errors.conflict('This settlement is already completed');
    }

    const isPayer = String(st.fromUserId) === req.user.id;
    const isReceiver = String(st.toUserId) === req.user.id;
    const isOwner = ROLE_RANK[member.role] >= ROLE_RANK.OWNER;

    if (req.body.action === 'MARK_PAID') {
      if (!isPayer && !isOwner) {
        throw Errors.forbidden('Only the paying member or trip OWNER can mark this as paid');
      }
      st.status = 'USER_REPORTED';
      if (req.body.paymentMethod) st.paymentMethod = req.body.paymentMethod;
      if (req.body.upiTransactionId !== undefined) st.upiTransactionId = req.body.upiTransactionId;
      if (req.body.notes !== undefined) st.notes = req.body.notes;
      await st.save();

      await recordAudit({
        tripId: st.tripId,
        actorUserId: req.user.id,
        action: 'SETTLEMENT_MARKED_PAID',
        entityType: 'Settlement',
        entityId: st._id,
        metadata: { amountPaise: st.amountPaise, paymentMethod: st.paymentMethod },
      });

      const populated = await Settlement.findById(st._id)
        .populate('fromUserId', 'name email')
        .populate('toUserId', 'name email')
        .lean();

      return sendSuccess(
        res,
        { settlement: serializeSettlement(populated) },
        { message: 'Marked as paid — awaiting receiver confirmation' }
      );
    }

    if (!isReceiver && !isOwner) {
      throw Errors.forbidden('Only the receiving member or trip OWNER can confirm/reject a repayment');
    }

    st.status = req.body.action === 'CONFIRM' ? 'COMPLETED' : 'REJECTED';
    st.confirmedBy = req.user.id;
    st.confirmedAt = new Date();
    if (req.body.notes !== undefined) st.notes = req.body.notes;
    await st.save();

    await recordAudit({
      tripId: st.tripId,
      actorUserId: req.user.id,
      action: req.body.action === 'CONFIRM' ? 'SETTLEMENT_CONFIRMED' : 'SETTLEMENT_REJECTED',
      entityType: 'Settlement',
      entityId: st._id,
      metadata: { amountPaise: st.amountPaise },
    });

    const populated = await Settlement.findById(st._id)
      .populate('fromUserId', 'name email phone upiHandle')
      .populate('toUserId', 'name email phone upiHandle')
      .lean();

    sendSuccess(
      res,
      { settlement: serializeSettlement(populated) },
      { message: st.status === 'COMPLETED' ? 'Settlement confirmed' : 'Settlement rejected' }
    );
  })
);

export default router;
