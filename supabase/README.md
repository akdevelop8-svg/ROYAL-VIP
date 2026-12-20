# ROYAL-DEMO Supabase staging operations

## Project

- Project: `ROYAL-DEMO`
- Project ref: `yhtesxucmwcivndygscj`
- Region: `eu-west-1`
- Vercel project: `royal-vip-staging`
- Git branch: `staging-royal-demo-flow`

The project is isolated from the existing Ethio Online Marketing database. The currently connected Supabase organization is `akdevelop3@gmail.com's Org`; the connected account did not expose the separately named `Ethio Online Market organization`.

## Non-cash boundary

All monetary-looking values are synthetic `DEMO_CREDIT`. They have no cash value and cannot be redeemed, transferred to a bank or exchanged. Deposit/withdrawal workflows only create admin-reviewable demo records. An approved withdrawal keeps the demo-credit hold; a rejected request appends a compensating credit to release that hold. No external payout is performed.

## Database

The project has 10 RLS-protected public tables:

- `profiles`: safe profile data; phone, invitation code, account status.
- `user_roles`: server-managed `customer` / `admin` role.
- `demo_wallets`: non-negative `DEMO_CREDIT` balance.
- `demo_credit_ledger`: append-only ledger; balance changes are trigger-applied.
- `vip_plans`: 10 demo plans, daily demo credit, duration, 24-hour claim interval, purchase cap.
- `vip_purchases`: plan ownership, purchase idempotency, start and expiry.
- `admin_audit_logs`: append-only admin actions and review reasons.
- `demo_benefit_rules`: Day 5 / Day 7 welfare eligibility rules.
- `demo_claims`: one-time welfare and per-purchase manual VIP claims.
- `demo_requests`: pending / approved / rejected demo top-up and withdrawal requests.

RLS is enabled on all exposed tables. Grants are column/table limited. Role checks call `private.is_royal_admin()` in the non-exposed `private` schema, which reads database-managed `user_roles`, not client-editable user metadata. Customers can read only their own wallet balance. Admins can review customer profiles, request statuses, transaction ledger entries and audit history, but cannot read customer rows from `demo_wallets`. Clients cannot edit roles, wallet balances, ledger rows, claims or request approvals.

## Hosted phone signup configuration

The current hosted `ROYAL-DEMO` Auth project reports phone signups as disabled. The connected Supabase project tools do not expose the hosted Auth-provider configuration, so this setting has not been changed here.

Before a real customer phone signup can work, the project owner must enable the Phone provider / phone signups in **Authentication → Sign In / Providers → Phone** and configure an SMS delivery provider under the Auth SMS settings. Keep phone confirmation enabled; do not use auto-confirm or a test OTP as a substitute for verifying a real user's number. SMS-provider credentials must remain in Supabase secrets/settings and must never be committed to GitHub, Vercel browser variables, or shared in chat.

No administrator account has been created or provisioned. The project owner must first create and verify their own account through the normal Auth flow, then follow the admin SQL provisioning steps below. Never send a password, OTP, service-role key, or access token in chat.

## Auth roles and provisioning

New Auth users are assigned `customer` by the Auth user-created trigger. To provision the intended trusted administrator account, first create that account through Supabase Auth using a test phone controlled by the project owner. Then run the following SQL in the Supabase SQL Editor, replacing the UUID with that account's Auth user UUID:

```sql
update public.user_roles
set role = 'admin'
where user_id = 'AUTH_USER_UUID';

update public.profiles
set username = 'ROYAL'
where id = 'AUTH_USER_UUID';
```

Do not grant a role based on browser-submitted data or an unverified phone number. Role changes after provisioning must use the `admin-set-user-role` Edge Function, which validates the caller and writes an audit record.

The frontend does not disable or bypass phone confirmation. When the project requires phone verification, signup will not establish an authenticated session until the provider confirms the number. A project-owner-controlled test number is required for full customer sign-in E2E.

## Edge Functions

All seven sources are versioned under `supabase/functions` and deployed:

- `login-by-identifier`: pre-auth function (`verify_jwt=false` intentionally) that performs password sign-in through Supabase Auth and returns the resulting session. It accepts only a valid password; admin username lookup maps to the provisioned admin phone.
- `purchase-demo-vip`: JWT-verified; checks the current user and performs an atomic/idempotent demo purchase.
- `claim-demo-benefit`: JWT-verified; runs the 24-hour manual VIP claim or one-time Day 5/Day 7 welfare marker.
- `submit-demo-request`: JWT-verified; creates non-cash demo top-up/withdrawal requests; withdrawal holds demo credits immediately.
- `admin-review-demo-request`: JWT-verified; checks the server-managed admin role, approves/rejects demo requests, and appends an audit entry.
- `admin-update-customer`: JWT-verified; admin-only customer restriction/restore with audit logging.
- `admin-set-user-role`: JWT-verified; admin-only role management with self/last-admin protections and audit logging.

Every privileged function uses the server-side Edge Function service-role secret. Never add it to Vite, the frontend, or GitHub.

## Vercel Preview variables

Only these non-secret variables are set for Preview deployments of `staging-royal-demo-flow`:

```env
VITE_SUPABASE_URL=https://yhtesxucmwcivndygscj.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<project-publishable-key>
```

The public publishable key does not bypass RLS. No Supabase service-role key is present in Vercel browser variables.

## App integration status

The staging React service adapter uses Supabase Auth/Postgres/Edge Functions for the core account, profile, wallet, VIP plan/purchase, manual claim, welfare, demo request, customer management, and audit workflows.

Not yet connected in this Supabase staging adapter: support tickets, broadcast publishing, gift codes, multi-level team/reward calculations, bank-account management, transaction PIN management, and any cash payment/payout processing. Those sections are disabled or return empty data; do not treat them as live operations.

## Verification

- SQL workflow/RLS tests: `supabase/tests/royal_demo_workflows_and_rls.sql`. Creates synthetic Auth users inside a transaction and rolls all test rows back.
- Manual browser test procedure: `docs/STAGING-E2E-CHECKLIST.md`.
- GitHub Actions checks: TypeScript, seven Deno Edge Functions, production build, and unit tests.
- No production deployment or main-branch merge is part of this staging task.

## Migration reproducibility

The remote project's migration history has 16 registered versions. The latest additive migration, `20261220151908_add_missing_foreign_key_indexes.sql`, is now committed under `supabase/migrations` and matches the applied remote change.

The earlier 15 migrations were applied through the Supabase management API and their original SQL bodies are not available from the remote migration-name history. They are not yet represented as a complete local CLI migration chain. Therefore, a fresh-project `supabase db push` is not yet a verified, reproducible setup path. To finish that part safely, the original SQL migration sources or an audited baseline schema snapshot must be recovered and checked into this branch; do not assume the migration names alone are sufficient.

The latest DB change adds indexes to the five foreign-key columns identified by Supabase's performance linter. It does not alter RLS, roles, wallet logic or application behavior.
