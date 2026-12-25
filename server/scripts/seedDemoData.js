import { logger } from '../src/config/logger.js';
import { hashPassword } from '../src/utils/password.js';
import { User } from '../src/modules/users/user.model.js';
import { Trip } from '../src/modules/trips/trip.model.js';
import { TripMember } from '../src/modules/members/member.model.js';
import { Expense } from '../src/modules/expenses/expense.model.js';
import { ExpenseSplit } from '../src/modules/splits/split.model.js';
import { Settlement } from '../src/modules/settlements/settlement.model.js';

export async function seedDemoData() {
  const hash = await hashPassword('Demo@1234');
  const [lohith, ananya, rohan, karthik] = await User.create([
    {
      name: 'Lohith Reddy',
      email: 'lohith@tripsplit.app',
      phone: '+919876543210',
      passwordHash: hash,
      upiHandle: 'lohith@ybl',
    },
    {
      name: 'Ananya Sharma',
      email: 'ananya@tripsplit.app',
      phone: '+919876543211',
      passwordHash: hash,
      upiHandle: 'ananya@okaxis',
    },
    {
      name: 'Rohan Nair',
      email: 'rohan@tripsplit.app',
      phone: '+919876543212',
      passwordHash: hash,
      upiHandle: 'rohan@paytm',
    },
    {
      name: 'Karthik Iyer',
      email: 'karthik@tripsplit.app',
      phone: '+919876543213',
      passwordHash: hash,
      upiHandle: 'karthik@ibl',
    },
  ]);

  const pondi = await Trip.create({
    name: 'Pondicherry',
    description: 'Coastal weekend trip — White Town, Rock Beach & ECR drive',
    currency: 'INR',
    budgetPaise: 450000,
    startDate: new Date('2026-12-25'),
    endDate: new Date('2026-12-27'),
    status: 'ACTIVE',
    ownerId: lohith._id,
  });

  await TripMember.create([
    { tripId: pondi._id, userId: lohith._id, role: 'OWNER', personalBudgetPaise: 180000 },
    { tripId: pondi._id, userId: ananya._id, role: 'ADMIN', personalBudgetPaise: 100000 },
    { tripId: pondi._id, userId: rohan._id, role: 'MEMBER', personalBudgetPaise: 90000 },
    { tripId: pondi._id, userId: karthik._id, role: 'MEMBER', personalBudgetPaise: 80000 },
  ]);

  const villa = await Expense.create({
    tripId: pondi._id,
    title: 'Seaside Villa Stay',
    amountPaise: 200000,
    category: 'Accommodation',
    paymentMethod: 'PhonePe',
    upiTransactionId: '435912847201',
    paidBy: lohith._id,
    createdBy: lohith._id,
    expenseDate: new Date('2026-12-25'),
    status: 'VERIFIED',
    splitType: 'EQUAL',
  });
  await ExpenseSplit.create([
    { tripId: pondi._id, expenseId: villa._id, userId: lohith._id, sharePaise: 50000 },
    { tripId: pondi._id, expenseId: villa._id, userId: ananya._id, sharePaise: 50000 },
    { tripId: pondi._id, expenseId: villa._id, userId: rohan._id, sharePaise: 50000 },
    { tripId: pondi._id, expenseId: villa._id, userId: karthik._id, sharePaise: 50000 },
  ]);

  const fuel = await Expense.create({
    tripId: pondi._id,
    title: 'HP Fuel Station ECR',
    amountPaise: 68000,
    category: 'Petrol',
    paymentMethod: 'Google Pay',
    upiTransactionId: '435919283741',
    paidBy: rohan._id,
    createdBy: rohan._id,
    expenseDate: new Date('2026-12-25'),
    status: 'PENDING_VERIFICATION',
    splitType: 'EQUAL',
  });
  await ExpenseSplit.create([
    { tripId: pondi._id, expenseId: fuel._id, userId: lohith._id, sharePaise: 17000 },
    { tripId: pondi._id, expenseId: fuel._id, userId: ananya._id, sharePaise: 17000 },
    { tripId: pondi._id, expenseId: fuel._id, userId: rohan._id, sharePaise: 17000 },
    { tripId: pondi._id, expenseId: fuel._id, userId: karthik._id, sharePaise: 17000 },
  ]);

  const cafe = await Expense.create({
    tripId: pondi._id,
    title: 'Coromandel Cafe Brunch',
    amountPaise: 54000,
    category: 'Food',
    paymentMethod: 'Paytm',
    upiTransactionId: '435920112948',
    paidBy: ananya._id,
    createdBy: ananya._id,
    expenseDate: new Date('2026-12-26'),
    status: 'USER_REPORTED',
    splitType: 'CUSTOM_AMOUNT',
  });
  await ExpenseSplit.create([
    { tripId: pondi._id, expenseId: cafe._id, userId: lohith._id, sharePaise: 15000 },
    { tripId: pondi._id, expenseId: cafe._id, userId: ananya._id, sharePaise: 13000 },
    { tripId: pondi._id, expenseId: cafe._id, userId: rohan._id, sharePaise: 13000 },
    { tripId: pondi._id, expenseId: cafe._id, userId: karthik._id, sharePaise: 13000 },
  ]);

  const scooter = await Expense.create({
    tripId: pondi._id,
    title: 'Rock Beach Scooter Rental',
    amountPaise: 29000,
    category: 'Transport',
    paymentMethod: 'Cash',
    paidBy: karthik._id,
    createdBy: karthik._id,
    expenseDate: new Date('2026-12-27'),
    status: 'VERIFIED',
    splitType: 'INDIVIDUAL',
  });
  await ExpenseSplit.create([
    { tripId: pondi._id, expenseId: scooter._id, userId: karthik._id, sharePaise: 29000, percentBps: 10000 },
  ]);

  await Settlement.create({
    tripId: pondi._id,
    fromUserId: ananya._id,
    toUserId: lohith._id,
    amountPaise: 26000,
    type: 'SHOULD_GIVE',
    paymentMethod: 'PhonePe',
    upiTransactionId: '435928001122',
    status: 'USER_REPORTED',
    recordedBy: ananya._id,
    notes: 'Sent via PhonePe — please confirm receipt',
  });

  const gokarna = await Trip.create({
    name: 'Gokarna Beach',
    description: 'Om Beach & Kudle Beach trail',
    currency: 'INR',
    budgetPaise: 1400000,
    startDate: new Date('2027-01-15'),
    endDate: new Date('2027-01-18'),
    status: 'ACTIVE',
    ownerId: lohith._id,
  });
  await TripMember.create([
    { tripId: gokarna._id, userId: lohith._id, role: 'OWNER', personalBudgetPaise: 600000 },
    { tripId: gokarna._id, userId: ananya._id, role: 'MEMBER', personalBudgetPaise: 400000 },
    { tripId: gokarna._id, userId: rohan._id, role: 'MEMBER', personalBudgetPaise: 400000 },
  ]);
  const stay = await Expense.create({
    tripId: gokarna._id,
    title: 'Homestay Advance Booking',
    amountPaise: 420000,
    category: 'Accommodation',
    paymentMethod: 'PhonePe',
    upiTransactionId: '435991827364',
    paidBy: lohith._id,
    createdBy: lohith._id,
    expenseDate: new Date('2026-12-20'),
    status: 'VERIFIED',
    splitType: 'EQUAL',
  });
  await ExpenseSplit.create([
    { tripId: gokarna._id, expenseId: stay._id, userId: lohith._id, sharePaise: 140000 },
    { tripId: gokarna._id, expenseId: stay._id, userId: ananya._id, sharePaise: 140000 },
    { tripId: gokarna._id, expenseId: stay._id, userId: rohan._id, sharePaise: 140000 },
  ]);

  logger.info('Seeded demo users (login: lohith@tripsplit.app or 9876543210 / Demo@1234) and 2 trips');
}
