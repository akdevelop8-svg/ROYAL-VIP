# ROYAL staging E2E checklist

All checks are against the isolated `ROYAL-DEMO` Supabase project and non-cash `DEMO_CREDIT` data only. No production deployment or `main`-branch change is part of this work.

## Implemented on the staging branch

- [x] Signup form keeps exactly four fields: phone number, password, confirm password and invitation code.
- [x] Login form keeps exactly two fields: phone number and password.
- [x] Registration no longer calls Supabase Phone Auth and does not send SMS, OTP or email.
- [x] New accounts remain pending until a direct phone call is completed and an administrator confirms it.
- [x] A new admin-only Edge Function records phone-call verification and an audit entry.
- [x] Protected Edge Functions check the server-managed phone verification timestamp and active account status.
- [x] All 10 exposed public tables apply an additional restrictive RLS policy for verified, active accounts.
- [x] Duplicate phone numbers are blocked by a unique index.
- [x] Signup attempts are rate-limited to five attempts per IP hash per hour.
- [x] The initial administrator bootstrap is documented in `supabase/README.md`.
- [x] All wallet-like balances remain non-cash, non-transferable `DEMO_CREDIT`; there is no external deposit or payout integration.

## Supabase schema checks

- [x] `profiles.phone_verified_at` exists.
- [x] `public.allow_royal_phone_signup(text)` exists and is executable only by `service_role`.
- [x] `private.is_royal_phone_verified()` exists and is used by the restrictive RLS policy.
- [x] The `verified_phone_required` policy is installed on all 10 public RLS tables.
- [ ] Run the updated SQL workflow test after the CI run; it now includes an unverified-user access-denial check.

The 10 protected tables are `profiles`, `user_roles`, `demo_wallets`, `demo_credit_ledger`, `vip_plans`, `vip_purchases`, `admin_audit_logs`, `demo_benefit_rules`, `demo_claims`, and `demo_requests`.

## Project-owner actions

- [ ] Create the first owner-controlled account through the four-field signup form.
- [ ] Call that phone number and confirm the person controls it.
- [ ] Perform the one-time initial admin bootstrap SQL in `supabase/README.md`.
- [ ] Sign in as admin using phone number + password.
- [ ] Use **Customer Management → Confirm Call** only after completing the customer's phone call.

## Browser E2E — after the first admin is provisioned

- [ ] Register a customer with the four required signup fields.
- [ ] Confirm signup succeeds without SMS, OTP or email.
- [ ] Confirm login is blocked while the phone verification state is pending.
- [ ] From the admin screen, search the customer by phone and confirm the pending-call status.
- [ ] Complete a real phone call and use **Confirm Call** in the admin screen.
- [ ] Confirm the customer can now log in with phone + password.
- [ ] Confirm duplicate signup with the same number is rejected.
- [ ] Confirm a pending/unverified account cannot read profiles, wallets or other protected tables, even with a direct authenticated session.
- [ ] Confirm the existing DEMO plan, claim and request workflows still work only for verified accounts.
- [ ] Confirm no CBE/Telebirr, bank transfer, cash deposit or payout is connected.

## CI and deployment

- [ ] GitHub Actions: TypeScript, all nine Deno Edge Functions, build, and unit tests pass.
- [ ] Supabase Edge Function deployment: both new functions and the updated login/protected functions are ACTIVE.
- [ ] Vercel Preview build for `staging-royal-demo-flow` is READY and protected by SSO.
- [ ] Verify `main` remains unchanged and no Production deployment was created.

## Migration reproducibility

The prior 15 remote migration SQL bodies are not present in this repository; only the later additive SQL was versioned. The new phone verification SQL is committed separately as an idempotent additive migration. A fresh-project `supabase db push` is not yet a verified, reproducible setup path until the missing original baseline migrations are recovered or an audited complete baseline is created.
