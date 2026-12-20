# ROYAL — Supabase DEMO staging

A React + TypeScript + Vite application backed by an isolated Supabase DEMO project.

> **DEMO ONLY:** Every wallet unit, VIP plan price, daily claim, top-up request, and withdrawal request is synthetic `DEMO_CREDIT`. It has no cash value, cannot be redeemed or exchanged, and no real funds or external payouts are processed.

## Staging resources

- Supabase project: `ROYAL-DEMO` (`yhtesxucmwcivndygscj`, `eu-west-1`)
- Vercel project: `royal-vip-staging`
- Git branch: `staging-royal-demo-flow`
- [GitHub staging branch](https://github.com/akdevelop8-svg/ROYAL-VIP/tree/staging-royal-demo-flow)
- [Vercel staging preview](https://royal-vip-staging-git-staging-royal-demo-flow-akdevelop8-svg.vercel.app)
- [Supabase setup and operations](supabase/README.md)
- [Rollback-safe SQL workflow/RLS test](supabase/tests/royal_demo_workflows_and_rls.sql)
- [Manual staging E2E checklist](docs/STAGING-E2E-CHECKLIST.md)

The existing `main` branch and the separate Ethio Online Marketing Supabase project are not used by this staging environment.

## Supabase-backed app services

When the two staging-only Vite variables are present, the React service adapters use Supabase Auth, Postgres, and JWT-verified Edge Functions for:

- Customer registration and phone/password sign-in.
- Profile, server-managed customer/admin role lookup, and password changes.
- Demo wallet balance and append-only transaction ledger.
- VIP plan listing, purchase confirmation, per-user purchase cap, 24-hour manual claims, expiry checks, and claim history.
- Day 5 / Day 7 welfare check-ins and duplicate prevention.
- Synthetic top-up and withdrawal requests, admin review, and audit history.
- Customer list, customer detail, and restrict/restore status controls.

Without Supabase environment variables, the existing local Express/SQLite DEMO adapter remains available for local development. Do not configure the Supabase variables for a production deployment.

## Authentication and test accounts

The app does not bypass Supabase phone-confirmation settings. Depending on the Supabase Auth phone provider configuration, registration may require phone verification before it returns an authenticated session. The UI reports this rather than creating an unverified login session. Use a test number controlled by the project owner.

New registrations always receive the `customer` role. A trusted project owner must provision the intended administrator account in Supabase SQL Editor as described in [supabase/README.md](supabase/README.md). Never make a user an admin based on a browser-supplied role.

## Disabled in this DEMO release

- Real CBE, Telebirr, bank, card, crypto or other payment rails.
- Cash value, profit, commissions, referral rewards, cash-equivalent welfare rewards, and withdrawals.
- Bank-account collection and transaction PIN setup.
- Gift-code issuance/redemption, support ticket workflows, and broadcast administration have not yet been migrated to Supabase and are disabled/not available in the Supabase staging adapter.

## Local development and checks

```bash
bun install --frozen-lockfile
bun run dev
```

Verification commands:

```bash
bun run lint
bun run build
bunx tsx --test src/utils/ledgerMath.test.ts src/utils/validation.test.ts
deno check --node-modules-dir=auto supabase/functions/purchase-demo-vip/index.ts
```

GitHub Actions also type-checks all deployed Edge Function sources. The complete database workflow/RLS check runs in a transaction and rolls its synthetic records back; see the SQL test file.

## Supabase environment variables

Vercel Preview for `staging-royal-demo-flow` contains only:

```env
VITE_SUPABASE_URL=https://yhtesxucmwcivndygscj.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<project-publishable-key>
```

Never place the Supabase service-role secret in frontend variables, source control, or browser code.
