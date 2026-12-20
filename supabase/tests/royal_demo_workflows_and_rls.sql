-- ROYAL-DEMO workflow + RLS integration test.
-- Run ONLY against the isolated ROYAL-DEMO project using the Supabase SQL Editor.
-- The test creates temporary synthetic Auth users and DEMO_CREDIT rows inside a
-- transaction, then ROLLBACKs everything. It never sends or models a real payout.

begin;

do $$
declare
  v_customer uuid := '00000000-0000-4000-8000-000000000101';
  v_admin uuid := '00000000-0000-4000-8000-000000000102';
  v_plan uuid;
  v_purchase uuid;
  v_expiring_purchase uuid;
  v_request uuid;
  v_balance_before bigint;
  v_balance_after bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  insert into auth.users(
    id, aud, role, phone, encrypted_password, raw_app_meta_data,
    raw_user_meta_data, created_at, updated_at, phone_confirmed_at,
    is_sso_user, is_anonymous
  )
  values
    (v_customer, 'authenticated', 'authenticated', '+251900000101', '',
     '{"provider":"phone","providers":["phone"]}'::jsonb,
     '{"display_name":"ROYAL Test Customer","invitation_code":"100000"}'::jsonb,
     now() - interval '8 days', now(), now(), false, false),
    (v_admin, 'authenticated', 'authenticated', '+251900000102', '',
     '{"provider":"phone","providers":["phone"]}'::jsonb,
     '{"display_name":"ROYAL Test Admin","invitation_code":"100000"}'::jsonb,
     now() - interval '8 days', now(), now(), false, false);

  update public.profiles
     set created_at = now() - interval '8 days',
         phone_verified_at = now()
   where id in (v_customer, v_admin);

  update public.user_roles
     set role = 'admin'
   where user_id = v_admin;

  update public.profiles
     set username = 'ROYAL_TEST_ADMIN'
   where id = v_admin;

  insert into public.demo_credit_ledger(
    user_id, entry_type, amount_delta, unit, idempotency_key, note, created_by
  )
  values (
    v_customer, 'demo_seed', 5000, 'DEMO_CREDIT', gen_random_uuid(),
    'Test fixture: non-cash DEMO credits', v_admin
  );

  select id into v_plan
    from public.vip_plans
   where code = 'ROYAL_VIP_1';

  -- VIP purchase and idempotent retry.
  select purchase_id into v_purchase
    from public.purchase_demo_vip_plan(
      v_customer, v_plan, '10000000-0000-4000-8000-000000000101'
    );

  if not exists (
    select 1 from public.vip_purchases
    where id = v_purchase and user_id = v_customer
  ) then
    raise exception 'VIP purchase record test failed';
  end if;

  perform public.purchase_demo_vip_plan(
    v_customer, v_plan, '10000000-0000-4000-8000-000000000101'
  );

  if (select count(*) from public.vip_purchases where user_id = v_customer) <> 1 then
    raise exception 'Idempotent purchase retry created a duplicate purchase';
  end if;

  -- 24-hour manual claim, claim history, and duplicate prevention.
  perform public.claim_demo_vip_daily(
    v_customer, v_purchase, '20000000-0000-4000-8000-000000000101'
  );

  if (
    select count(*) from public.demo_claims
    where user_id = v_customer and claim_type = 'vip_daily' and purchase_id = v_purchase
  ) <> 1 then
    raise exception 'VIP claim history test failed';
  end if;

  begin
    perform public.claim_demo_vip_daily(
      v_customer, v_purchase, '20000000-0000-4000-8000-000000000102'
    );
    raise exception 'Duplicate 24-hour claim was not blocked';
  exception when others then
    if position('once every' in sqlerrm) = 0 then raise; end if;
  end;

  -- The configured duration is authoritative for expiry.
  select purchase_id into v_expiring_purchase
    from public.purchase_demo_vip_plan(
      v_customer, v_plan, '10000000-0000-4000-8000-000000000102'
    );

  update public.vip_purchases
     set expires_at = starts_at + interval '2 seconds'
   where id = v_expiring_purchase;
  perform pg_sleep(3);

  begin
    perform public.claim_demo_vip_daily(
      v_customer, v_expiring_purchase, '20000000-0000-4000-8000-000000000103'
    );
    raise exception 'Expired VIP plan was allowed to claim';
  exception when others then
    if position('expired' in sqlerrm) = 0 then raise; end if;
  end;

  -- Per-user/per-plan purchase cap is enforced in the server-side RPC.
  perform public.purchase_demo_vip_plan(
    v_customer, v_plan, '10000000-0000-4000-8000-000000000103'
  );

  begin
    perform public.purchase_demo_vip_plan(
      v_customer, v_plan, '10000000-0000-4000-8000-000000000104'
    );
    raise exception 'VIP purchase cap was not enforced';
  exception when others then
    if position('purchase limit' in sqlerrm) = 0 then raise; end if;
  end;

  -- Day 5 / Day 7 welfare markers and one-time duplicate protection.
  perform public.claim_demo_welfare(
    v_customer, 'welfare_5d', '30000000-0000-4000-8000-000000000101'
  );
  perform public.claim_demo_welfare(
    v_customer, 'welfare_7d', '30000000-0000-4000-8000-000000000102'
  );

  begin
    perform public.claim_demo_welfare(
      v_customer, 'welfare_5d', '30000000-0000-4000-8000-000000000103'
    );
    raise exception 'Duplicate welfare claim was not blocked';
  exception when others then
    if position('already claimed' in sqlerrm) = 0 then raise; end if;
  end;

  -- Withdrawal request reserves demo credits. Rejection releases them.
  select balance into v_balance_before
    from public.demo_wallets where user_id = v_customer;

  select request_id into v_request
    from public.create_demo_request(v_customer, 'withdrawal', 140, 'RLS test hold');

  select balance into v_balance_after
    from public.demo_wallets where user_id = v_customer;

  if v_balance_after <> v_balance_before - 140 then
    raise exception 'Withdrawal demo hold was not reserved';
  end if;

  perform public.review_demo_request(v_admin, v_request, 'rejected', 'Test rejection and release');

  select balance into v_balance_after
    from public.demo_wallets where user_id = v_customer;

  if v_balance_after <> v_balance_before then
    raise exception 'Rejected demo withdrawal did not release its hold';
  end if;

  -- Approved top-up credits only DEMO_CREDIT and creates an audit event.
  select request_id into v_request
    from public.create_demo_request(v_customer, 'deposit', 800, 'RLS test simulated top-up');

  perform public.review_demo_request(v_admin, v_request, 'approved', 'Test demo credit approval');

  if not exists (
    select 1 from public.admin_audit_logs
    where target_id = v_request::text and action = 'demo_request_reviewed'
  ) then
    raise exception 'Admin audit row missing for demo request review';
  end if;

  -- Approved withdrawal keeps the prior hold and does not debit twice.
  select balance into v_balance_before
    from public.demo_wallets where user_id = v_customer;

  select request_id into v_request
    from public.create_demo_request(v_customer, 'withdrawal', 150, 'RLS test approved hold');

  select balance into v_balance_after
    from public.demo_wallets where user_id = v_customer;

  if v_balance_after <> v_balance_before - 150 then
    raise exception 'Approved withdrawal hold was not reserved';
  end if;

  perform public.review_demo_request(v_admin, v_request, 'approved', 'Test simulated approval only');

  select balance into v_balance_after
    from public.demo_wallets where user_id = v_customer;

  if v_balance_after <> v_balance_before - 150 then
    raise exception 'Approved request debited demo credits a second time';
  end if;
end;
$$;

-- RLS and privileges: a customer can read only their own data, cannot edit
-- other profiles, cannot alter roles/ledger and cannot directly call claim RPCs.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000101"}',
  true
);

do $$
declare
  v_count integer;
  v_affected integer;
begin
  select count(*) into v_count from public.profiles;
  if v_count <> 1 then raise exception 'Customer profile RLS isolation failed: %', v_count; end if;

  select count(*) into v_count from public.demo_wallets;
  if v_count <> 1 then raise exception 'Customer wallet RLS isolation failed: %', v_count; end if;

  update public.profiles
     set display_name = 'Unauthorized test change'
   where id = '00000000-0000-4000-8000-000000000102';

  get diagnostics v_affected = row_count;
  if v_affected <> 0 then raise exception 'Customer updated another user profile'; end if;

  if has_table_privilege('authenticated', 'public.user_roles', 'UPDATE') then
    raise exception 'Authenticated role has unexpected user_roles UPDATE privilege';
  end if;

  if has_table_privilege('authenticated', 'public.demo_credit_ledger', 'INSERT') then
    raise exception 'Authenticated role has unexpected ledger INSERT privilege';
  end if;

  if has_function_privilege('authenticated', 'public.claim_demo_vip_daily(uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'Authenticated role can call the direct claim RPC';
  end if;

  begin
    update public.demo_credit_ledger set note = 'tamper'
     where user_id = '00000000-0000-4000-8000-000000000101';
    raise exception 'Customer mutated append-only ledger';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;

-- A phone-auth-confirmed account is still blocked until an administrator's call confirmation.
update public.profiles
   set phone_verified_at = null
 where id = '00000000-0000-4000-8000-000000000101';
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000101"}',
  true
);

do $
declare
  v_count integer;
begin
  select count(*) into v_count from public.profiles;
  if v_count <> 0 then raise exception 'Unverified phone can read profiles'; end if;

  select count(*) into v_count from public.demo_wallets;
  if v_count <> 0 then raise exception 'Unverified phone can read a wallet'; end if;
end;
$;

reset role;
update public.profiles
   set phone_verified_at = now()
 where id = '00000000-0000-4000-8000-000000000101';

select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000102"}',
  true
);
set local role authenticated;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.profiles;
  if v_count <> 2 then raise exception 'Admin read-all profiles test failed: %', v_count; end if;

  select count(*) into v_count from public.admin_audit_logs;
  if v_count < 2 then raise exception 'Admin audit read policy test failed'; end if;

  if exists (
    select 1 from public.demo_wallets
    where user_id = '00000000-0000-4000-8000-000000000101'
  ) then
    raise exception 'Admin unexpectedly read a customer wallet balance';
  end if;
end;
$$;

reset role;
rollback;
