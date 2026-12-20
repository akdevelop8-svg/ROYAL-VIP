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

## Account signup and manual phone-call verification

The public signup form collects exactly four fields: phone number, password, password confirmation, and invitation code. Login collects only phone number and password. No SMS provider, OTP, email address, email confirmation link, paid phone service, or external identity provider is used.

Signup creates a Supabase Auth password account with an internal non-deliverable address under `accounts.royal.invalid`. This is an implementation detail only; customers never enter or receive an email address. The profile stores the customer's phone number in `profiles.phone_e164`, while `profiles.phone_verified_at` remains null. No session is issued by registration.

An administrator must call the number and confirm that it belongs to the customer. Only then can an already phone-verified administrator use **Customer Management → Confirm Call**. The server-side `admin-verify-phone` function confirms the internal Auth identity, sets `phone_verified_at`, and records an immutable audit entry. Login-by-phone is enabled only after both the profile timestamp and server-managed Auth metadata are confirmed.

Until the call is confirmed:
- the customer cannot sign in through the ROYAL login screen;
- all 10 exposed public tables apply an additional restrictive RLS check that denies the authenticated user access;
- every protected Edge Function checks the server-managed verification timestamp before performing an action.

Signup attempts are rate-limited to five per IP hash per hour. Phone numbers are normalized to Ethiopian mobile format and protected by a unique database index. Clients cannot update `phone_verified_at`, roles, or verification metadata.

The internal `.invalid` address is never used to send mail. There is no SMS, OTP, email confirmation message, or external provider in this flow. A project owner must still perform the initial trusted administrator setup described below.

## Initial administrator setup

There is no public admin-claim form. The project owner must create the first account through the normal four-field signup screen, then manually call and verify that number before granting the initial administrator role. Because there is not yet an administrator to press **Confirm Call**, perform this one-time bootstrap in the Supabase SQL Editor only after the call is complete:

1. Query pending accounts and identify the account that was just called:

```sql
select p.id, p.phone_e164, p.created_at
from public.profiles p
join public.user_roles r on r.user_id = p.id
where p.phone_verified_at is null
  and r.role = 'customer'
order by p.created_at desc;
```

2. Replace `AUTH_USER_UUID` below with the exact UUID returned for the number you called:

```sql
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now()),
    raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('royal_phone_verified', true)
where id = 'AUTH_USER_UUID'
  and email like 'royal-phone-%@accounts.royal.invalid';

update public.profiles
set phone_verified_at = now(),
    username = 'ROYAL'
where id = 'AUTH_USER_UUID';

update public.user_roles
set role = 'admin'
where user_id = 'AUTH_USER_UUID';
```

After this one-time owner action, sign in with that account's **phone number and password**. New customer verification is then done from the admin Customer Management page, using **Confirm Call** only after the phone call has been completed. Never assign an admin role based on a browser-supplied value or an unverified phone number. Do not share passwords, tokens, service-role keys, or database credentials in chat or GitHub.

## Edge Functions

All nine sources are versioned under `supabase/functions`; deploy status is tracked separately from source changes:

- `register-by-phone`: public pre-auth function (`verify_jwt=false`) that validates a phone, invitation code and password, applies IP rate limiting, and creates a pending account without sending SMS or email.
- `login-by-identifier`: public pre-auth function (`verify_jwt=false`) that accepts a phone number only, blocks pending/unverified numbers, and returns a password-authenticated session after manual call verification.
- `admin-verify-phone`: JWT-verified; admin-only, confirms a customer only after the operator attests that a direct phone call was completed, and writes a verification audit entry.
- `purchase-demo-vip`: JWT-verified; checks the current user and performs an atomic/idempotent demo purchase.
- `claim-demo-benefit`: JWT-verified; runs the 24-hour manual VIP claim or one-time Day 5/Day 7 welfare marker.
- `submit-demo-request`: JWT-verified; creates non-cash demo top-up/withdrawal requests; withdrawal holds demo credits immediately.
- `admin-review-demo-request`: JWT-verified; checks the server-managed admin role, approves/rejects demo requests, and appends an audit entry.
- `admin-update-customer`: JWT-verified; admin-only customer restriction/restore with audit logging.
- `admin-set-user-role`: JWT-verified; admin-only role management with self/last-admin protections and audit logging.

All protected functions verify the caller's phone verification timestamp and account status before privileged work. Every function that needs elevated database access uses the server-side Edge Function service-role secret. Never add it to Vite, the frontend, or GitHub.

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
- GitHub Actions checks: TypeScript, nine Deno Edge Functions, production build, and unit tests.
- No production deployment or main-branch merge is part of this staging task.

## Migration reproducibility

The remote project's migration history has 16 registered versions. The latest additive migration, `20261220151908_add_missing_foreign_key_indexes.sql`, is now committed under `supabase/migrations` and matches the applied remote change.

The earlier 15 migrations were applied through the Supabase management API and their original SQL bodies are not available from the remote migration-name history. They are not yet represented as a complete local CLI migration chain. Therefore, a fresh-project `supabase db push` is not yet a verified, reproducible setup path. To finish that part safely, the original SQL migration sources or an audited baseline schema snapshot must be recovered and checked into this branch; do not assume the migration names alone are sufficient.

The latest DB change adds indexes to the five foreign-key columns identified by Supabase's performance linter. It does not alter RLS, roles, wallet logic or application behavior.
