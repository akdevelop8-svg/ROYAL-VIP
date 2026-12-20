# ROYAL — Invest Like Royalty (DEMO Application)

A mobile-first React + TypeScript + Vite web application demonstrating the **ROYAL** VIP membership interface, simulated append-only ledger, three-level demo referral network, and 11-section Admin Console.

> **DEMO NOTICE:** All accounts, wallet balances, recharges, withdrawals, daily-credit previews, referral rewards, and gift codes in this build use **synthetic local demo data only**. No real money is collected, transferred, invested, or paid out.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

To run the unit tests for pure accounting and validation logic:

```bash
npx --yes tsx --test src/utils/ledgerMath.test.ts src/utils/validation.test.ts
```

## Testing Key Flows

1. **Registration & Login**:
   - Visit `/register` (or click **New here? Create Account**).
   - Enter a `+251` 9–10 digit phone number, login password, confirm password, and numeric invitation code (e.g. `100001`).
   - Click **Request OTP** to display a simulated 6-digit test OTP code, enter it, and submit **REGISTER**.
   - On `/login`, sign in with your newly registered account or use the **Demo Customer** / **Demo Admin** instant synthetic session buttons.
2. **Recharge, Purchase, & Test Clock**:
   - On `/recharge`, submit a simulated top-up request with a demo reference number.
   - Sign in as **Demo Admin** -> open **Recharge Review** -> approve the request.
   - Return to the Customer session -> check updated computed balance -> click **Demo Purchase** on a ROYAL VIP plan -> go to **Income** -> click **Run Next Demo Day** to simulate the `00:00` daily credit in the append-only ledger.
3. **Withdrawal Simulator**:
   - In **Me → Security Settings**, configure a Transaction Security Password (pre-seeded Demo Customer uses `1234` until changed).
   - Go to **Withdraw**, enter an amount (`>= Br 140`), inspect the live `15%` demo fee breakdown, enter your transaction password, and submit.
   - Admin can approve, complete, or reject (which appends a reversing ledger credit).

## Supabase Migration Readiness

All business operations are isolated behind interfaces in `src/services/interfaces.ts` and currently implemented by `src/services/demoServices.ts` using `localStorage`. See the **Demo Config & Migration** section inside the Admin Console for the full Supabase Auth, RLS, append-only PostgreSQL ledger, and Edge Function checklist.
