-- ROYAL staging: username/password authentication without phone or email verification.

create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_display_name text;
  v_username text;
  v_referred_by_code text;
  v_phone_e164 text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    'ROYAL Member'
  );
  v_username := nullif(
    lower(regexp_replace(trim(coalesce(new.raw_user_meta_data ->> 'username', '')), '\s+', ' ', 'g')),
    ''
  );
  v_referred_by_code := nullif(trim(new.raw_user_meta_data ->> 'invitation_code'), '');
  v_phone_e164 := coalesce(
    nullif(trim(new.phone), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone_e164'), '')
  );

  if v_username is not null and (
    char_length(v_username) < 3 or
    char_length(v_username) > 40 or
    v_username !~ '^[[:alnum:]][[:alnum:] ._-]*$'
  ) then
    raise exception 'Username must contain 3 to 40 valid characters';
  end if;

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

  insert into public.profiles(id, display_name, phone_e164, username, referred_by_code)
  values(new.id, v_display_name, v_phone_e164, v_username, v_referred_by_code)
  on conflict(id) do nothing;

  insert into public.user_roles(user_id, role)
  values(new.id, 'customer')
  on conflict(user_id) do nothing;

  insert into public.demo_wallets(user_id, balance, unit)
  values(new.id, 0, 'DEMO_CREDIT')
  on conflict(user_id) do nothing;

  return new;
end;
$function$;

create or replace function private.is_royal_account_active()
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
      and p.account_status = 'active'
  );
$function$;

revoke all on function private.is_royal_account_active() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_royal_account_active() to authenticated, service_role;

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
    execute format('drop policy if exists account_active_required on public.%I', v_table);
    execute format(
      'create policy account_active_required on public.%I as restrictive for all to authenticated using ((select private.is_royal_account_active())) with check ((select private.is_royal_account_active()))',
      v_table
    );
  end loop;
end;
$block$;
