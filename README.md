# ROYAL — Invest Like Royalty (DEMO Application)

A responsive React + TypeScript + Vite web application demonstrating the **ROYAL** VIP membership interface, simulated append-only ledger, three-level demo referral network, and 11-section Admin Console.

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
   - Registration has no OTP step. Submit the form to create a synthetic demo account.
   - On `/login`, sign in with your newly registered account or use the **Demo Customer** / **Demo Admin** instant synthetic session buttons.
2. **Recharge, Plan Review, & Manual Income Claims**:
   - On `/recharge`, submit a simulated top-up request of at least **Br 800** with a demo reference number.
   - Sign in as **Demo Admin** -> open **Recharge Review** -> approve the synthetic request.
   - Return to the Customer session -> open a VIP plan's **Details** -> review it -> press **Confirm Demo Purchase**.
   - Go to **Income**. Each plan becomes claimable after its 24-hour interval; press **Claim Demo Credit** for that plan. No credits occur automatically. Claims stop when that plan reaches its configured number of days.
3. **Withdrawal Simulator**:
   - In **Me → Security Settings**, configure a Transaction Security Password (pre-seeded Demo Customer uses `1234` until changed).
   - Go to **Withdraw**, enter an amount (`>= Br 140`), inspect the live `15%` demo fee breakdown, enter your transaction password, and submit.
   - Admin can approve, complete, or reject (which appends a reversing ledger credit).

## Supabase Migration Readiness

Business operations are isolated behind interfaces in `src/services/interfaces.ts` and currently use the local DEMO API backed by SQLite. Supabase is not connected yet. See the **Demo Config & Migration** section inside the Admin Console for the planned Supabase Auth, RLS, append-only PostgreSQL ledger, and Edge Function checklist.
