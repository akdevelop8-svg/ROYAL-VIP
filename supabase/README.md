# ROYAL DEMO Supabase setup

- Supabase project: `ROYAL-DEMO`
- Project ref: `yhtesxucmwcivndygscj`
- Region: `eu-west-1`
- Git integration: this repository, branch `staging-royal-demo-flow`
- All functionality described here is a non-cash DEMO. `DEMO_CREDIT` is synthetic, non-redeemable, and cannot be withdrawn or exchanged.

## Deployed database foundation

The remote `public` schema currently contains:

- `profiles`: user-facing profile attributes, FK to `auth.users`.
- `user_roles`: server-managed `customer` / `admin` role registry. Registration always creates `customer`.
- `demo_wallets`: only `DEMO_CREDIT`; non-negative balance.
- `demo_credit_ledger`: append-only, unique idempotency keys; balance change is applied by a trigger.
- `vip_plans`: 10 seeded demo membership tiers and duration values.
- `vip_purchases`: idempotent demo plan purchases and expiry timestamps.
- `admin_audit_logs`: append-only admin activity records.

RLS is enabled on all seven public tables. The public Data API is granted only the SELECT/UPDATE operations required by the current owner/admin policies. Role checks use server-controlled `app_metadata`, never editable user metadata.

## Edge Function

`purchase-demo-vip` is deployed with JWT verification enabled. Its source is stored at `supabase/functions/purchase-demo-vip/index.ts`. It validates the user's access token with Auth, then performs a server-only RPC using the Edge Function's secret service-role credential. Never place the service-role credential in frontend code or a `VITE_*` variable.

## Environment

The Vercel project `royal-vip-staging` is linked to this repo. The Supabase URL and publishable key are configured only for the `staging-royal-demo-flow` Preview environment.

Local Vite setup can use:

```env
VITE_SUPABASE_URL=https://yhtesxucmwcivndygscj.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
```

The publishable key is designed for browser use, but it does not bypass RLS. Keep all privileged keys server-side.

## Not yet migrated

The existing React UI still talks to the local Express/SQLite demo API. The new Supabase project and schema are deployed, but the app's registration/login/profile/wallet/history services have not yet been switched from SQLite to Supabase Auth/Postgres. Do not claim the app is fully connected until those service adapters and an end-to-end test are complete.

Phone + password sign-up without OTP does not prove phone ownership. Keep no-OTP flows limited to synthetic test accounts. For real accounts, require a verified contact method and appropriate account-recovery safeguards.

## Schema source control

The schema was applied to the remote DEMO project through the Supabase management interface. A CLI-generated migration file has not yet been committed to this repository; generate and check in migrations using the Supabase CLI before using this schema as a reproducible deployment pipeline.
