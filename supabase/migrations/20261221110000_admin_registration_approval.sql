alter table public.profiles
  alter column account_status set default 'pending';

alter table public.profiles
  drop constraint if exists profiles_account_status_check;

alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('pending', 'active', 'restricted'));

create or replace function public.admin_approve_customer_registration(
  p_actor_user_id uuid,
  p_customer_user_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(((select auth.jwt())->>'role'), '') <> 'service_role' then
    raise exception 'Trusted server access required';
  end if;

  if not exists (
    select 1 from public.user_roles
    where user_id = p_actor_user_id and role = 'admin'
  ) then
    raise exception 'Administrator authorization required';
  end if;

  if not exists (
    select 1 from public.user_roles
    where user_id = p_customer_user_id and role = 'customer'
  ) then
    raise exception 'Customer account was not found';
  end if;

  update public.profiles
  set account_status = 'active'
  where id = p_customer_user_id and account_status = 'pending';

  if not found then
    raise exception 'Customer account is not awaiting approval';
  end if;

  insert into public.admin_audit_logs(actor_user_id, action, target_type, target_id, metadata)
  values (
    p_actor_user_id, 'registration_approved', 'customer', p_customer_user_id::text,
    jsonb_build_object('decision', 'approved', 'reason', left(coalesce(p_reason, ''), 500), 'phone_verified', false)
  );
end;
$function$;

revoke all on function public.admin_approve_customer_registration(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_approve_customer_registration(uuid, uuid, text) to service_role;
