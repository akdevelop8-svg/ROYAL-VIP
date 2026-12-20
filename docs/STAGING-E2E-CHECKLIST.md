# ROYAL staging E2E checklist

All checks are against the isolated `ROYAL-DEMO` project and non-cash `DEMO_CREDIT` data only.

## Automated checks

- [x] GitHub staging branch separated from `main`.
- [x] Supabase table RLS and client grant checks.
- [x] SQL test: purchase and idempotency.
- [x] SQL test: 24-hour manual claim and duplicate prevention.
- [x] SQL test: VIP expiry denies a claim.
- [x] SQL test: per-user plan purchase cap.
- [x] SQL test: Day 5 / Day 7 welfare eligibility and duplicate prevention.
- [x] SQL test: demo top-up approval, withdrawal hold, rejection release, and approval without external payout.
- [x] SQL test: customer RLS isolation and admin read access.
- [x] Five missing foreign-key indexes added in migration `20261220151908_add_missing_foreign_key_indexes.sql`.
- [x] Supabase Security Advisor check completed with no security findings.
- [x] GitHub Actions run #58 passed TypeScript, all seven Deno Edge Functions, frontend build, and unit tests.

The SQL checks above were executed via Supabase SQL Editor in a transaction with synthetic test Auth users and `ROLLBACK`. They leave no demo users, claims, purchases or requests behind. The committed script is available at `supabase/tests/royal_demo_workflows_and_rls.sql`.

## Hosted Auth prerequisite — project owner action

- [ ] Enable the Phone provider and phone signups in Supabase **Authentication → Sign In / Providers → Phone**.
- [ ] Configure the hosted SMS delivery provider in Supabase Auth settings; keep phone confirmation enabled.
- [ ] Complete a real phone-confirmation signup using a number controlled by the project owner.
- [ ] Only after successful verification, provision the intended test administrator using the trusted SQL steps in `supabase/README.md`.

The connected project tools do not expose hosted Auth-provider settings, so the Phone signup toggle has not been changed by this workflow. Do not use auto-confirm or publicly shared test OTPs to bypass verification. Never store passwords, OTPs, service-role keys, or access tokens in GitHub or chat.

## Customer browser E2E — requires a project-owner-controlled test number

- [ ] Register using a phone number controlled by the project owner.
- [ ] Complete Supabase phone confirmation if the Auth project requires it.
- [ ] Sign in with phone + password; refresh the page and confirm the session refreshes.
- [ ] Confirm the profile and customer role are loaded from Supabase.
- [ ] Read the VIP plan list; confirm all values are labelled `DEMO_CREDIT`.
- [ ] Open plan details and explicitly confirm a demo purchase.
- [ ] Try a purchase past the plan cap; confirm server-side rejection.
- [ ] Submit an eligible VIP claim; confirm the second claim is blocked for 24 hours.
- [ ] Check claim history and confirm a purchase expiry blocks later claims.
- [ ] Check Day 5 / Day 7 welfare markers; only record each once when eligible.
- [ ] Submit a simulated top-up request and a simulated withdrawal request.
- [ ] Confirm transaction history and wallet balances show only DEMO credits.
- [ ] Confirm no bank details, transaction PIN, external payout or receipt upload is offered.

## Admin browser E2E — requires a provisioned test admin

- [ ] Create a test Auth user controlled by the project owner.
- [ ] Provision `user_roles.role='admin'` and `profiles.username='ROYAL'` through the trusted SQL Editor.
- [ ] Sign in through the same login screen using the provisioned admin username + password.
- [ ] Verify the customer list and masked phone values.
- [ ] Restrict and restore a synthetic customer; confirm audit entries.
- [ ] Approve a synthetic demo top-up; confirm the demo ledger credit and audit record.
- [ ] Reject a synthetic demo withdrawal; confirm the held demo credits are released.
- [ ] Approve a synthetic demo withdrawal; confirm the hold remains deducted, with no payout.
- [ ] Confirm the audit history shows the actor, action, decision and reason.
- [ ] Confirm support, broadcast, gift-code, bank and payout features remain disabled/not connected.

## Migration reproducibility

- [x] Latest additive DB migration is committed to `supabase/migrations` and matches the applied remote migration version.
- [ ] Recover the original SQL bodies for the earlier 15 remote migrations, or create and review a complete baseline schema migration, before claiming fresh-project CLI deployment is reproducible.

## Deployment verification

- [x] Latest GitHub workflow finished successfully (run #58).
- [x] Latest Vercel deployment for `staging-royal-demo-flow` is `READY` and target is Preview.
- [x] Preview deployment has Vercel SSO protection enabled; browser access requires an authorized project/team account.
- [x] Confirmed `main` remains unchanged; the staging branch has not been merged or promoted to Production.
