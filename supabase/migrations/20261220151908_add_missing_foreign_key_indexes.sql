-- Add indexes for foreign-key columns flagged by Supabase Database Linter.
-- These are additive and do not change row-level security or application behavior.

create index if not exists admin_audit_logs_actor_user_id_idx
  on public.admin_audit_logs (actor_user_id);

create index if not exists demo_credit_ledger_created_by_idx
  on public.demo_credit_ledger (created_by);

create index if not exists demo_requests_reviewed_by_idx
  on public.demo_requests (reviewed_by);

create index if not exists user_roles_assigned_by_idx
  on public.user_roles (assigned_by);

create index if not exists vip_purchases_plan_id_idx
  on public.vip_purchases (plan_id);
