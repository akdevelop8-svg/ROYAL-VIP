# ROYAL DEMO Supabase setup

- Supabase project: `ROYAL-DEMO`
- Project ref: `yhtesxucmwcivndygscj`
- Region: `eu-west-1`
- Linked Vercel project: `royal-vip-staging`
- Linked Git branch: `staging-royal-demo-flow`
- All balances and purchase activity are synthetic `DEMO_CREDIT`, non-redeemable, and have no cash value.

## Database objects

The remote project contains these public tables:

- `profiles`: safe profile attributes keyed to `auth.users`.
- `user_roles`: server-managed `customer` / `admin` role registry. New users are always created as `customer`.
- `demo_wallets`: non-negative balances restricted to the `DEMO_CREDIT` unit.
- `demo_credit_ledger`: append-only ledger with unique idempotency keys and an atomic wallet-balance trigger.
- `vip_plans`: 10 demo membership tiers.
- `vip_purchases`: idempotent plan activations and expiry.
- `admin_audit_logs`: append-only admin activity history.

RLS is enabled on all seven public tables. Exposed table access is grant-limited. The RLS policies call `private.is_royal_admin()`, a fixed-search-path SECURITY DEFINER helper in the non-exposed `private` schema. It checks the database-managed `user_roles` table, not user-editable metadata.

### Role provisioning

Signup creates a `customer` role and no user can update `user_roles` through the browser. After a trusted test admin account has been created in Supabase Auth, an authorized project owner must provision its UUID in the SQL Editor:

```sql
update public.user_roles
set role = 'admin'
where user_id = 'AUTH_USER_UUID';
```

Replace the placeholder with the intended Auth user's UUID. Do not grant admin based on a phone number supplied by the browser. Subsequent role changes must use the server-only role-management path; each change writes an audit event.

## Server-side functions

- `purchase-demo-vip`: deployed with JWT verification enabled. It validates the caller's Auth access token and delegates the demo purchase to a server-only database function. The ledger debit and purchase record are atomic and idempotent.
- `admin-set-user-role`: deployed with JWT verification enabled. It confirms the caller is already an admin, prevents self-demotion and removal of the last admin, then calls the server-only role manager. Role changes are audit logged.

Both functions use the Supabase Edge Function's server-side service-role secret. Never add the service-role secret to frontend code, GitHub, or any `VITE_*` variable.

## Vercel Preview configuration

The separate Vercel project `royal-vip-staging` is linked to this repository. The following non-secret variables are scoped only to Preview deployments from `staging-royal-demo-flow`:

```env
VITE_SUPABASE_URL=https://yhtesxucmwcivndygscj.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
```

The publishable key is intended for browser use; it does not bypass RLS. The project is not yet deployed.

## Current integration status

The Supabase project, schema, policies, role-management and demo-purchase Edge Functions are deployed. The current React application still uses its existing local Express/SQLite demo services for registration, login, profile, wallet, plans, and history. These app services have not yet been migrated to Supabase Auth/Postgres, and no end-to-end Auth or browser-to-Edge-Function test has been completed. Therefore this is a backend foundation, not yet a fully Supabase-connected website.

Phone/password sign-up without OTP does not prove phone ownership. Keep no-OTP registration limited to synthetic test accounts. For real accounts, require a verified contact method and appropriate recovery safeguards.

## Migration reproducibility

The database changes were applied to the remote DEMO project through the Supabase management interface. A Supabase CLI-generated migration history has not yet been committed. Before using this as a repeatable deployment pipeline, generate migration files with the Supabase CLI and validate them against a clean staging database.
