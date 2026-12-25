import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';

let replSet;
let app;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await connectDB(uri);
  app = createApp();
});

afterAll(async () => {
  await disconnectDB();
  if (replSet) await replSet.stop();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

async function registerAndToken(name, email, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/register').send({ name, email, password });
  expect(res.status).toBe(201);
  return { token: res.body.data.token, user: res.body.data.user };
}

describe('TripSplit Full-Stack API Integration (Stateless JWT + MongoDB Transactions)', () => {
  it('enforces auth registration, duplicate email, login, profile & password change', async () => {
    const alice = await registerAndToken('Alice', 'alice@test.com');
    expect(alice.user.passwordHash).toBeUndefined();

    // Duplicate email rejected
    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alice2', email: 'alice@test.com', password: 'Password123!' });
    expect(dup.status).toBe(409);

    // Wrong password rejected
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@test.com', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    // Profile update
    const prof = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ upiHandle: 'alice@ybl' });
    expect(prof.status).toBe(200);
    expect(prof.body.data.user.upiHandle).toBe('alice@ybl');

    // Change password
    const cp = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' });
    expect(cp.status).toBe(200);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@test.com', password: 'NewPassword456!' });
    expect(newLogin.status).toBe(200);
  });

  it('strictly verifies JWT signature, expiration, issuer, and audience on every request', async () => {
    const { user } = await registerAndToken('Bob', 'bob@test.com');

    // Missing token
    const noTok = await request(app).get('/api/v1/auth/me');
    expect(noTok.status).toBe(401);

    // Wrong secret
    const badSig = jwt.sign({ sub: user.id, tokenType: 'access' }, 'wrong-secret-key-wrong-secret-key', {
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: '1h',
    });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${badSig}`)).status).toBe(401);

    // Wrong issuer
    const badIss = jwt.sign({ sub: user.id, tokenType: 'access' }, env.JWT_SECRET, {
      issuer: 'other-issuer',
      audience: env.JWT_AUDIENCE,
      expiresIn: '1h',
    });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${badIss}`)).status).toBe(401);

    // Wrong audience
    const badAud = jwt.sign({ sub: user.id, tokenType: 'access' }, env.JWT_SECRET, {
      issuer: env.JWT_ISSUER,
      audience: 'other-client',
      expiresIn: '1h',
    });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${badAud}`)).status).toBe(401);

    // Expired token
    const expired = jwt.sign({ sub: user.id, tokenType: 'access' }, env.JWT_SECRET, {
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: -10,
    });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
  });

  it('handles full Pondicherry flow: trip, RBAC, splits, idempotency, balances, settlements, alerts & CSV', async () => {
    const a = await registerAndToken('Person A', 'a@trip.com');
    const b = await registerAndToken('Person B', 'b@trip.com');
    const c = await registerAndToken('Person C', 'c@trip.com');
    const d = await registerAndToken('Person D', 'd@trip.com');
    const outsider = await registerAndToken('Outsider', 'out@trip.com');

    // Create Pondicherry trip (₹4,500)
    const tripRes = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        name: 'Pondicherry',
        budgetPaise: 450000,
        currency: 'INR',
        startDate: '2026-12-25',
        endDate: '2026-12-27',
      });
    expect(tripRes.status).toBe(201);
    const tripId = tripRes.body.data.trip.id;

    // Adding member without personal budget MUST fail validation (422)
    const missingBudget = await request(app)
      .post(`/api/v1/trips/${tripId}/members`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({ email: b.user.email, role: 'ADMIN' });
    expect(missingBudget.status).toBe(422);

    // Add B (ADMIN, ₹1,000), C (MEMBER, ₹900), D (MEMBER, ₹800)
    for (const [m, role, personalBudgetPaise] of [
      [b, 'ADMIN', 100000],
      [c, 'MEMBER', 90000],
      [d, 'MEMBER', 80000],
    ]) {
      const addRes = await request(app)
        .post(`/api/v1/trips/${tripId}/members`)
        .set('Authorization', `Bearer ${a.token}`)
        .send({ email: m.user.email, role, personalBudgetPaise });
      expect(addRes.status).toBe(201);
    }

    // Privacy check: list view NEVER leaks any other member's budget (even to ADMIN/OWNER)
    const listAsOwner = await request(app)
      .get(`/api/v1/trips/${tripId}/members`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(listAsOwner.status).toBe(200);
    expect(listAsOwner.body.data.myBudget.budgetPaise).toBe(450000);
    for (const row of listAsOwner.body.data.members) {
      expect(row.personalBudgetPaise).toBeUndefined();
    }

    // Privacy check: regular MEMBER C sees ONLY their own budget, gets 403 on B's overview
    const listAsC = await request(app)
      .get(`/api/v1/trips/${tripId}/members`)
      .set('Authorization', `Bearer ${c.token}`);
    expect(listAsC.body.data.myBudget.budgetPaise).toBe(90000);
    expect(
      (
        await request(app)
          .get(`/api/v1/trips/${tripId}/members/${b.user.id}/overview`)
          .set('Authorization', `Bearer ${c.token}`)
      ).status
    ).toBe(403);

    // On-click admin check: OWNER A CAN open B's private overview
    const ovB = await request(app)
      .get(`/api/v1/trips/${tripId}/members/${b.user.id}/overview`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(ovB.status).toBe(200);
    expect(ovB.body.data.budget.budgetPaise).toBe(100000);

    // Outsider cannot read trip
    expect(
      (await request(app).get(`/api/v1/trips/${tripId}`).set('Authorization', `Bearer ${outsider.token}`)).status
    ).toBe(403);

    // MEMBER cannot archive trip (OWNER only)
    expect(
      (await request(app).delete(`/api/v1/trips/${tripId}`).set('Authorization', `Bearer ${c.token}`)).status
    ).toBe(403);

    // Hotel expense: ₹2,000 paid by A, split equally across A, B, C, D (₹500 each) with Idempotency-Key
    const hotelPayload = {
      tripId,
      title: 'Hotel Expense',
      amountPaise: 200000,
      category: 'Accommodation',
      paymentMethod: 'PhonePe',
      upiTransactionId: '435912847201',
      paidBy: a.user.id,
      expenseDate: '2026-12-25',
      splitType: 'EQUAL',
      participantIds: [a.user.id, b.user.id, c.user.id, d.user.id],
    };
    const key = 'idem-hotel-0001';
    const exp1 = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .set('Idempotency-Key', key)
      .send(hotelPayload);
    expect(exp1.status).toBe(201);
    expect(exp1.body.data.expense.status).toBe('USER_REPORTED'); // Never auto-verified!

    // Replay with same Idempotency-Key returns exact cached response without duplicate
    const replay = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .set('Idempotency-Key', key)
      .send(hotelPayload);
    expect(replay.status).toBe(201);
    expect(replay.headers['x-idempotent-replay']).toBe('true');
    expect(replay.body.data.expense.id).toBe(exp1.body.data.expense.id);

    // Reusing key with different payload yields 409 Conflict
    const conflict = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .set('Idempotency-Key', key)
      .send({ ...hotelPayload, amountPaise: 250000 });
    expect(conflict.status).toBe(409);

    // Custom split mismatch rejected (422)
    const badCustom = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        tripId,
        title: 'Bad Cafe Split',
        amountPaise: 50000,
        category: 'Food',
        paymentMethod: 'Paytm',
        paidBy: a.user.id,
        expenseDate: '2026-12-26',
        splitType: 'CUSTOM_AMOUNT',
        customShares: [
          { userId: a.user.id, sharePaise: 20000 },
          { userId: b.user.id, sharePaise: 20000 }, // sums to 40000 != 50000
        ],
      });
    expect(badCustom.status).toBe(422);

    // Concurrent financial updates: add 2 expenses totaling ₹1,510 -> total spent ₹3,510 (78% warning!)
    const [rFuel, rScooter] = await Promise.all([
      request(app)
        .post('/api/v1/expenses')
        .set('Authorization', `Bearer ${b.token}`)
        .send({
          tripId,
          title: 'Petrol',
          amountPaise: 100000,
          category: 'Petrol',
          paymentMethod: 'Google Pay',
          paidBy: b.user.id,
          expenseDate: '2026-12-25',
          splitType: 'INDIVIDUAL',
          participantIds: [b.user.id],
        }),
      request(app)
        .post('/api/v1/expenses')
        .set('Authorization', `Bearer ${c.token}`)
        .send({
          tripId,
          title: 'Cafe Dinner',
          amountPaise: 51000,
          category: 'Food',
          paymentMethod: 'Cash',
          paidBy: c.user.id,
          expenseDate: '2026-12-26',
          splitType: 'CUSTOM_AMOUNT',
          customShares: [
            { userId: c.user.id, sharePaise: 51000 },
          ],
        }),
    ]);
    expect(rFuel.status).toBe(201);
    expect(rScooter.status).toBe(201);

    // Verify privacy: regular MEMBER C must NOT see B's private INDIVIDUAL Petrol expense
    const cExps = await request(app)
      .get(`/api/v1/trips/${tripId}/expenses`)
      .set('Authorization', `Bearer ${c.token}`);
    expect(cExps.status).toBe(200);
    expect(cExps.body.data.expenses.some((e) => e.title === 'Petrol')).toBe(false);
    expect(cExps.body.data.expenses.some((e) => e.title === 'Hotel Expense')).toBe(true);
    expect(cExps.body.data.expenses.some((e) => e.title === 'Cafe Dinner')).toBe(true);

    // Direct GET on B's private expense returns 403 for MEMBER C
    expect(
      (
        await request(app)
          .get(`/api/v1/expenses/${rFuel.body.data.expense.id}`)
          .set('Authorization', `Bearer ${c.token}`)
      ).status
    ).toBe(403);

    // Verify balances: B, C, D each owe A ₹500 (50000 paise)
    const bal = await request(app)
      .get(`/api/v1/trips/${tripId}/balances`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(bal.status).toBe(200);
    expect(bal.body.data.conservationCheckPaise).toBe(0);
    const balMap = new Map(bal.body.data.balances.map((x) => [x.userId, x.netPaise]));
    expect(balMap.get(a.user.id)).toBe(150000); // +₹1,500
    expect(balMap.get(b.user.id)).toBe(-50000);
    expect(balMap.get(c.user.id)).toBe(-50000);
    expect(balMap.get(d.user.id)).toBe(-50000);

    // Budget warning at 75% (₹3,510 / ₹4,500 = 78%)
    const bud = await request(app)
      .get(`/api/v1/trips/${tripId}/budget`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(bud.status).toBe(200);
    expect(bud.body.data.usagePercent).toBe(78);
    expect(bud.body.data.warnings.some((w) => w.threshold === 75)).toBe(true);

    // Record repayment from B -> A with UTR (MUST NOT auto-complete!)
    const setRes = await request(app)
      .post(`/api/v1/trips/${tripId}/settlements`)
      .set('Authorization', `Bearer ${b.token}`)
      .set('Idempotency-Key', 'idem-settle-0001')
      .send({
        type: 'SHOULD_GIVE',
        fromUserId: b.user.id,
        toUserId: a.user.id,
        amountPaise: 50000,
        paymentMethod: 'PhonePe',
        upiTransactionId: '435928009999',
      });
    expect(setRes.status).toBe(201);
    expect(setRes.body.data.settlement.status).toBe('USER_REPORTED');
    expect(setRes.body.data.settlement.type).toBe('SHOULD_GIVE');
    const settlementId = setRes.body.data.settlement.id;

    // Dashboard pending settlements: B sees YOU_OWE, A sees OWED_TO_YOU
    const dashB = await request(app).get('/api/v1/dashboard').set('Authorization', `Bearer ${b.token}`);
    expect(dashB.status).toBe(200);
    expect(dashB.body.data.pendingSettlements.length).toBe(1);
    expect(dashB.body.data.pendingSettlements[0].direction).toBe('YOU_OWE');
    expect(dashB.body.data.pendingSettlements[0].counterpartyName).toBe('Person A');

    const dashA = await request(app).get('/api/v1/dashboard').set('Authorization', `Bearer ${a.token}`);
    expect(dashA.status).toBe(200);
    expect(dashA.body.data.pendingSettlements.length).toBe(1);
    expect(dashA.body.data.pendingSettlements[0].direction).toBe('OWED_TO_YOU');
    expect(dashA.body.data.pendingSettlements[0].counterpartyName).toBe('Person B');

    // Payer B cannot self-confirm receipt
    expect(
      (
        await request(app)
          .patch(`/api/v1/settlements/${settlementId}`)
          .set('Authorization', `Bearer ${b.token}`)
          .send({ action: 'CONFIRM' })
      ).status
    ).toBe(403);

    // Receiver A confirms receipt -> COMPLETED, B's net becomes 0, A's net becomes +₹1,000
    const confirmRes = await request(app)
      .patch(`/api/v1/settlements/${settlementId}`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({ action: 'CONFIRM' });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.settlement.status).toBe('COMPLETED');

    const balAfter = await request(app)
      .get(`/api/v1/trips/${tripId}/balances`)
      .set('Authorization', `Bearer ${a.token}`);
    const afterMap = new Map(balAfter.body.data.balances.map((x) => [x.userId, x.netPaise]));
    expect(afterMap.get(b.user.id)).toBe(0);
    expect(afterMap.get(a.user.id)).toBe(100000);
    expect(balAfter.body.data.conservationCheckPaise).toBe(0);

    // Analytics & CSV Export
    const csv = await request(app)
      .get(`/api/v1/trips/${tripId}/export`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Hotel Expense');
    expect(csv.text).toContain('435912847201');

    // OWNER can mark trip COMPLETED
    const compRes = await request(app)
      .patch(`/api/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({ status: 'COMPLETED' });
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.trip.status).toBe('COMPLETED');

    // OWNER can remove a member (D); MEMBER C cannot remove B (403)
    expect(
      (
        await request(app)
          .delete(`/api/v1/trips/${tripId}/members/${b.user.id}`)
          .set('Authorization', `Bearer ${c.token}`)
      ).status
    ).toBe(403);
    const remRes = await request(app)
      .delete(`/api/v1/trips/${tripId}/members/${d.user.id}`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(remRes.status).toBe(200);

    // OWNER can permanently delete trip (returns 404 afterward)
    const delRes = await request(app)
      .delete(`/api/v1/trips/${tripId}`)
      .set('Authorization', `Bearer ${a.token}`);
    expect(delRes.status).toBe(200);
    expect(
      (await request(app).get(`/api/v1/trips/${tripId}`).set('Authorization', `Bearer ${a.token}`)).status
    ).toBe(404);
  });

  it('auto-creates home screen payment reminders for unpaid members on Divide expense (₹150 / 4)', async () => {
    const lohith = await registerAndToken('Lohith', 'lohith-auto@trip.com');
    const rohan = await registerAndToken('Rohan', 'rohan-auto@trip.com');
    const ananya = await registerAndToken('Ananya', 'ananya-auto@trip.com');
    const karthik = await registerAndToken('Karthik', 'karthik-auto@trip.com');

    const tripRes = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${lohith.token}`)
      .send({
        name: 'Pondicherry Auto',
        budgetPaise: 500000,
        startDate: '2026-12-25',
        endDate: '2026-12-27',
      });
    const tripId = tripRes.body.data.trip.id;

    for (const m of [rohan, ananya, karthik]) {
      await request(app)
        .post(`/api/v1/trips/${tripId}/members`)
        .set('Authorization', `Bearer ${lohith.token}`)
        .send({ email: m.user.email, role: 'MEMBER', personalBudgetPaise: 100000 });
    }

    // ₹150 auto divided across 4 = ₹37.50 (3750 paise) each; Rohan, Ananya, Karthik didn't pay
    const exp = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${lohith.token}`)
      .send({
        tripId,
        title: 'Auto - White Town to Rock Beach',
        amountPaise: 15000,
        category: 'Transport',
        paymentMethod: 'Cash',
        paidBy: lohith.user.id,
        expenseDate: '2026-12-25',
        splitType: 'EQUAL',
        participantIds: [lohith.user.id, rohan.user.id, ananya.user.id, karthik.user.id],
        unpaidUserIds: [rohan.user.id, ananya.user.id, karthik.user.id],
      });
    expect(exp.status).toBe(201);
    const totalShares = exp.body.data.expense.splits.reduce((s, x) => s + x.sharePaise, 0);
    expect(totalShares).toBe(15000);

    // Rohan's home screen shows YOU_OWE ₹37.50 to Lohith for "Auto - White Town to Rock Beach"
    const rohanDash = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${rohan.token}`);
    expect(rohanDash.status).toBe(200);
    expect(rohanDash.body.data.pendingSettlements.length).toBe(1);
    const item = rohanDash.body.data.pendingSettlements[0];
    expect(item.direction).toBe('YOU_OWE');
    expect(item.amountPaise).toBe(3750);
    expect(item.counterpartyName).toBe('Lohith');
    expect(item.notes).toBe('Auto - White Town to Rock Beach');
    expect(item.status).toBe('PENDING');

    // Rohan pays Lohith in Cash -> MARK_PAID updates method to Cash & status to USER_REPORTED
    const markCash = await request(app)
      .patch(`/api/v1/settlements/${item.id}`)
      .set('Authorization', `Bearer ${rohan.token}`)
      .send({ action: 'MARK_PAID', paymentMethod: 'Cash' });
    expect(markCash.status).toBe(200);
    expect(markCash.body.data.settlement.status).toBe('USER_REPORTED');
    expect(markCash.body.data.settlement.paymentMethod).toBe('Cash');

    // Lohith confirms receipt of Cash -> COMPLETED
    const confirmCash = await request(app)
      .patch(`/api/v1/settlements/${item.id}`)
      .set('Authorization', `Bearer ${lohith.token}`)
      .send({ action: 'CONFIRM' });
    expect(confirmCash.status).toBe(200);
    expect(confirmCash.body.data.settlement.status).toBe('COMPLETED');
  });

  it('supports phone-only registration, phone login, adding trip members by phone, and past trip contact suggestions', async () => {
    const owner = await registerAndToken('Planner', 'planner-phone@trip.com');

    // Friend registers with phone number ONLY (no email)
    const friendReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Phone Friend',
      phone: '98765 43210',
      password: 'Password@123',
      defaultCurrency: 'INR',
    });
    expect(friendReg.status).toBe(201);
    expect(friendReg.body.data.user.phone).toBe('+919876543210');
    expect(friendReg.body.data.user.email).toBe('');

    // Login using formatted phone number
    const phoneLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: '+91 98765-43210',
      password: 'Password@123',
    });
    expect(phoneLogin.status).toBe(200);
    expect(phoneLogin.body.data.user.id).toBe(friendReg.body.data.user.id);

    // Create Trip 1 and add Phone Friend using phone number
    const t1 = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Trip One', budgetPaise: 300000, startDate: '2026-12-25', endDate: '2026-12-27' });
    const trip1Id = t1.body.data.trip.id;

    const addByPhone = await request(app)
      .post(`/api/v1/trips/${trip1Id}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ contact: '9876543210', role: 'MEMBER', personalBudgetPaise: 120000 });
    expect(addByPhone.status).toBe(201);
    expect(addByPhone.body.data.member.phone).toBe('+919876543210');

    // Create Trip 2 and verify Phone Friend appears in suggested contacts from past trips
    const t2 = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Trip Two', budgetPaise: 200000, startDate: '2026-12-28', endDate: '2026-12-30' });
    const trip2Id = t2.body.data.trip.id;

    const contactsRes = await request(app)
      .get(`/api/v1/trips/${trip2Id}/members/contacts`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(contactsRes.status).toBe(200);
    expect(contactsRes.body.data.contacts.some((c) => c.phone === '+919876543210')).toBe(true);
  });

  it('compresses uploaded receipt images to WebP, stores in MongoDB, and enforces member access', async () => {
    const { default: sharp } = await import('sharp');
    const owner = await registerAndToken('Receipt Owner', 'receipt-owner@trip.com');
    const outsider = await registerAndToken('Receipt Outsider', 'receipt-outsider@trip.com');

    const tripRes = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Receipt Trip', budgetPaise: 200000, startDate: '2026-12-25', endDate: '2026-12-27' });
    const tripId = tripRes.body.data.trip.id;

    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        tripId,
        title: 'Toll Receipt',
        amountPaise: 12000,
        category: 'Transport',
        paymentMethod: 'Cash',
        paidBy: owner.user.id,
        expenseDate: '2026-12-25',
        splitType: 'INDIVIDUAL',
        participantIds: [owner.user.id],
      });
    const expenseId = expRes.body.data.expense.id;

    const samplePng = await sharp({
      create: { width: 2000, height: 1500, channels: 3, background: { r: 15, g: 118, b: 110 } },
    })
      .png()
      .toBuffer();

    const uploadRes = await request(app)
      .post(`/api/v1/expenses/${expenseId}/receipt`)
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('receipt', samplePng, { filename: 'toll.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    const receipt = uploadRes.body.data.receipt;
    expect(receipt.provider).toBe('mongodb');
    expect(receipt.mimeType).toBe('image/webp');
    expect(receipt.sizeBytes).toBeLessThan(samplePng.length);

    // Owner can stream the stored WebP image
    const fetchOwner = await request(app)
      .get(receipt.url)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(fetchOwner.status).toBe(200);
    expect(fetchOwner.headers['content-type']).toContain('image/webp');

    // Outsider cannot read receipt
    const fetchOutsider = await request(app)
      .get(receipt.url)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(fetchOutsider.status).toBe(403);
  });
});
