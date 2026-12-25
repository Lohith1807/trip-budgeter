# TripSplit — Full-Stack Trip Budget & UPI Expense Management

Production-oriented **MERN** Modular Monolith with **strictly stateless REST APIs**, **integer-paise financial math**, MongoDB atomic transactions, UPI transaction reference tracking, group expense splitting, settlements, and a responsive React + Tailwind dashboard across **Desktop, Tablet, and Mobile**.

## Project Structure

```
Budgetapp/
├── client/          # React 18 + Vite + Tailwind CSS + Recharts + Lucide icons
├── server/          # Node.js + Express + Mongoose + Stateless JWT + Zod + Pino + Swagger
├── package.json     # Convenience monorepo scripts
└── README.md
```

## Architecture & Stateless JWT Design

- **Modular Monolith (`server/src/modules/`)**: `auth`, `users`, `trips`, `members`, `budgets`, `expenses`, `splits`, `settlements`, `analytics`.
- **Zero Server-Side Sessions**: No `express-session`, no sticky sessions, no WebSockets, no in-memory user state, no refresh-token store or deny-list.
- **Independent Verification**: Every protected request verifies JWT signature, expiration, issuer (`JWT_ISSUER`), audience (`JWT_AUDIENCE`), user record, trip membership, and RBAC role (`MEMBER < ADMIN < OWNER`).
- **Logout & Revocation Limitation**: Because no server-side session or token deny-list exists, logging out clears the JWT on the client only. Previously issued tokens remain valid until `JWT_EXPIRES_IN` elapses. Keep `JWT_EXPIRES_IN` short (default `2h`).
- **Integer Paise Precision**: All stored amounts (`amountPaise`, `budgetPaise`, `sharePaise`) are safe integers (`1 INR = 100 paise`). Equal and percentage splits use deterministic remainder allocation so shares always conserve the exact total (`sum(netPaise) === 0`).
- **UPI Reference Integrity**: A UPI transaction ID / UTR is stored as a `USER_REPORTED` reference only and is **never** automatically marked `VERIFIED` or `COMPLETED`. Repayments require explicit receiver (or trip `OWNER`) confirmation.
- **Idempotency**: `POST /api/v1/expenses` and `POST /api/v1/trips/:tripId/settlements` honor `Idempotency-Key` persisted in MongoDB (`idempotencyRecords` collection with 24h TTL).

## Local Development

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Update `MONGODB_URI` (MongoDB Atlas or replica set recommended for multi-document transactions) and generate a strong `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Run Backend & Frontend
```bash
# Terminal 1 — API (http://localhost:5000/api/v1 · Docs: http://localhost:5000/api/docs)
npm run dev:server

# Terminal 2 — Web App (http://localhost:5173)
npm run dev:client
```

## Testing & Production Build

```bash
# Run Vitest + Supertest integration suite (uses MongoMemoryReplSet with real transactions)
npm test

# Production build of React frontend
npm run build
```

## MongoDB Collections

1. `users` (unique `email`)
2. `trips`
3. `tripMembers` (unique `{ tripId, userId }`)
4. `expenses` (indexed `{ tripId, expenseDate }`, sparse `upiTransactionId`)
5. `expenseSplits` (unique `{ expenseId, userId }`)
6. `settlements`
7. `receipts`
8. `auditLogs`
9. `idempotencyRecords` (unique `{ key, userId, scope }`, 24h TTL)

## Deployment Notes

Deploy `server/` and `client/` independently:
- **Backend (`server/`)**: Render / Railway / Fly.io with `NODE_ENV=production`, `MONGODB_URI` (Atlas replica set), strong `JWT_SECRET`, `CORS_ORIGIN` pointing to your frontend URL, and `npm start`. Set `STORAGE_PROVIDER=cloudinary` with Cloudinary env vars for persistent cloud receipt uploads.
- **Frontend (`client/`)**: Vercel / Netlify with `VITE_API_URL=https://your-api-domain/api/v1`, build command `npm run build`, output directory `dist`. Configure SPA rewrite to `index.html`.
