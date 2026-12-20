-- ROYAL staging: manual phone-call verification without SMS/OTP.
-- All new accounts stay locked until an administrator confirms a completed phone call.

alter table public.profiles
  add column if not exists phone_verified_at timestamptz;
grant select (phone_verified_at) on public.profiles to authenticated;

create unique index if not exists profiles_phone_e164_uidx
  on public.profiles (phone_e164)
  where phone_e164 is not null;

create table if not exists private.royal_phone_signup_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}
create index if not exists royal_phone_signup_attempts_ip_time_idx
  on private.royal_phone_signup_attempts (ip_hash, attempted_at desc);
alter table private.royal_phone_signup_attempts enable row level security;
revoke all on table private.royal_phone_signup_attempts from public, anon, authenticated;
drop policy if exists service_role_manage_signup_attempts on private.royal_phone_signup_attempts;
create policy service_role_manage_signup_attempts
  on private.royal_phone_signup_attempts
  for all
  to service_role
  using (true)
  with check (true);

create or replace function public.allow_royal_phone_signup(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_attempts integer;
begin
  if coalesce(((select auth.jwt())->>'role'), '') <> 'service_role' then
    raise exception 'Trusted server access required';
  end if;
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid signup rate-limit key';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));

  delete from private.royal_phone_signup_attempts
  where attempted_at < clock_timestamp() - interval '24 hours';

  select count(*) into v_attempts
  from private.royal_phone_signup_attempts
  where ip_hash = p_ip_hash
    and attempted_at > clock_timestamp() - interval '1 hour';

  if v_attempts >= 5 then
    return false;
  end if;

  insert into private.royal_phone_signup_attempts (ip_hash)
  values (p_ip_hash);
  return true;
end;
$function$;

revoke all on function public.allow_royal_phone_signup(text) from public, anon, authenticated;
grant execute on function public.allow_royal_phone_signup(text) to service_role;

create or replace function private.is_royal_phone_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.phone_verified_at is not null
      and p.account_status = 'active'
  );
$function$;

revoke all on function private.is_royal_phone_verified() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_royal_phone_verified() to authenticated, service_role;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_display_name text;
  v_referred_by_code text;
  v_phone_e164 text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'),''),
    'ROYAL Member'
  );
  v_referred_by_code := nullif(trim(new.raw_user_meta_data ->> 'invitation_code'),'');
  v_phone_e164 := coalesce(
    nullif(trim(new.phone),''),
    nullif(trim(new.raw_user_meta_data ->> 'phone_e164'),'')
  );

  if v_referred_by_code is not null
     and v_referred_by_code !~ '^[0-9]{4,10}$' then
    raise exception 'Invitation code must contain 4 to 10 digits';
  end if;

  if v_referred_by_code is not null
     and v_referred_by_code <> '100000'
     and not exists (
       select 1 from public.profiles p
       where p.invitation_code = v_referred_by_code
     ) then
    raise exception 'Invitation code was not found';
  end if;

  insert into public.profiles(id,display_name,phone_e164,referred_by_code)
  values(new.id,v_display_name,v_phone_e164,v_referred_by_code)
  on conflict(id) do nothing;

  insert into public.user_roles(user_id,role)
  values(new.id,'customer')
  on conflict(user_id) do nothing;

  insert into public.demo_wallets(user_id,balance,unit)
  values(new.id,0,'DEMO_CREDIT')
  on conflict(user_id) do nothing;

  return new;
end;
$function$;

do $block$
declare
  v_table text;
begin
  foreach v_table in array array[
    'profiles',
    'user_roles',
    'demo_wallets',
    'demo_credit_ledger',
    'vip_plans',
    'vip_purchases',
    'admin_audit_logs',
    'demo_benefit_rules',
    'demo_claims',
    'demo_requests'
  ] loop
    execute format('drop policy if exists verified_phone_required on public.%I', v_table);
    execute format(
      'create policy verified_phone_required on public.%I as restrictive for all to authenticated using ((select private.is_royal_phone_verified())) with check ((select private.is_royal_phone_verified()))',
      v_table
    );
  end loop;
end;
$block$;
),
  attempted_at timestamptz not null default clock_timestamp()
);
alter table private.royal_phone_signup_attempts
  add column if not exists id bigint generated always as identity;
do $block$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'private.royal_phone_signup_attempts'::regclass
      and contype = 'p'
  ) then
    alter table private.royal_phone_signup_attempts
      add constraint royal_phone_signup_attempts_pkey primary key (id);
  end if;
end;
$block$;
create index if not exists royal_phone_signup_attempts_ip_time_idx
  on private.royal_phone_signup_attempts (ip_hash, attempted_at desc);
alter table private.royal_phone_signup_attempts enable row level security;
revoke all on table private.royal_phone_signup_attempts from public, anon, authenticated;

create or replace function public.allow_royal_phone_signup(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_attempts integer;
begin
  if coalesce(((select auth.jwt())->>'role'), '') <> 'service_role' then
    raise exception 'Trusted server access required';
  end if;
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid signup rate-limit key';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));

  delete from private.royal_phone_signup_attempts
  where attempted_at < clock_timestamp() - interval '24 hours';

  select count(*) into v_attempts
  from private.royal_phone_signup_attempts
  where ip_hash = p_ip_hash
    and attempted_at > clock_timestamp() - interval '1 hour';

  if v_attempts >= 5 then
    return false;
  end if;

  insert into private.royal_phone_signup_attempts (ip_hash)
  values (p_ip_hash);
  return true;
end;
$function$;

revoke all on function public.allow_royal_phone_signup(text) from public, anon, authenticated;
grant execute on function public.allow_royal_phone_signup(text) to service_role;

create or replace function private.is_royal_phone_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.phone_verified_at is not null
      and p.account_status = 'active'
  );
$function$;

revoke all on function private.is_royal_phone_verified() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_royal_phone_verified() to authenticated, service_role;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_display_name text;
  v_referred_by_code text;
  v_phone_e164 text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'),''),
    'ROYAL Member'
  );
  v_referred_by_code := nullif(trim(new.raw_user_meta_data ->> 'invitation_code'),'');
  v_phone_e164 := coalesce(
    nullif(trim(new.phone),''),
    nullif(trim(new.raw_user_meta_data ->> 'phone_e164'),'')
  );

  if v_referred_by_code is not null
     and v_referred_by_code !~ '^[0-9]{4,10}$' then
    raise exception 'Invitation code must contain 4 to 10 digits';
  end if;

  if v_referred_by_code is not null
     and v_referred_by_code <> '100000'
     and not exists (
       select 1 from public.profiles p
       where p.invitation_code = v_referred_by_code
     ) then
    raise exception 'Invitation code was not found';
  end if;

  insert into public.profiles(id,display_name,phone_e164,referred_by_code)
  values(new.id,v_display_name,v_phone_e164,v_referred_by_code)
  on conflict(id) do nothing;

  insert into public.user_roles(user_id,role)
  values(new.id,'customer')
  on conflict(user_id) do nothing;

  insert into public.demo_wallets(user_id,balance,unit)
  values(new.id,0,'DEMO_CREDIT')
  on conflict(user_id) do nothing;

  return new;
end;
$function$;

do $block$
declare
  v_table text;
begin
  foreach v_table in array array[
    'profiles',
    'user_roles',
    'demo_wallets',
    'demo_credit_ledger',
    'vip_plans',
    'vip_purchases',
    'admin_audit_logs',
    'demo_benefit_rules',
    'demo_claims',
    'demo_requests'
  ] loop
    execute format('drop policy if exists verified_phone_required on public.%I', v_table);
    execute format(
      'create policy verified_phone_required on public.%I as restrictive for all to authenticated using ((select private.is_royal_phone_verified())) with check ((select private.is_royal_phone_verified()))',
      v_table
    );
  end loop;
end;
$block$;
