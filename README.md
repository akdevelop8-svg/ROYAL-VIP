# ROYAL — Invest Like Royalty (DEMO Application)

A responsive React + TypeScript + Vite web application demonstrating the **ROYAL** membership interface, simulated ledger, demo referral directory, and Admin Console.

> **DEMO NOTICE:** All balances, purchases, recharge/withdrawal previews, income claims, and rewards in this build are synthetic demo data only. No money is collected, invested, transferred, or paid out. `DEMO_CREDIT` has no cash value and cannot be redeemed or withdrawn.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Unit tests:

```bash
npx --yes tsx --test src/utils/ledgerMath.test.ts src/utils/validation.test.ts
```

## Existing local DEMO flows

The current React app still uses the Express API backed by local SQLite for registration/login, profiles, demo wallet, demo VIP plan purchases/claims, history, and admin UI. It is not yet using Supabase Auth/Postgres at runtime.

## ROYAL-DEMO Supabase foundation

A separate Supabase project `ROYAL-DEMO` has been provisioned. Its schema contains profiles, server-managed user roles, demo wallets, an append-only demo ledger, VIP demo plans/purchases, and admin audit logs. RLS is enabled on every exposed table. Two JWT-verified Edge Functions are deployed for server-only demo plan purchase and admin role management.

Implementation notes and setup status: [`supabase/README.md`](supabase/README.md). Generated public database types: [`src/types/supabase.ts`](src/types/supabase.ts).

## Staging

The new Vercel project `royal-vip-staging` is linked to this GitHub repository. Supabase URL and publishable key are configured only for Preview deployments from branch `staging-royal-demo-flow`. No deployment has been created yet; the app-service migration and integration tests must be completed first.

See [`supabase/README.md`](supabase/README.md) for the remaining setup and security requirements.
