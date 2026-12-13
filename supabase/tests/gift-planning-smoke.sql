begin;

do $test$
declare
  target uuid := gen_random_uuid();
  buyer uuid := gen_random_uuid();
  other_buyer uuid := gen_random_uuid();
  editor uuid := gen_random_uuid();
  list_owner uuid := gen_random_uuid();
  invited_gift uuid := gen_random_uuid();
  offline_gift uuid := gen_random_uuid();
  batch_gift uuid := gen_random_uuid();
  dashboard jsonb;
begin
  if has_table_privilege('anon', 'public.sugarbyte_claim_details', 'select')
    or has_function_privilege('anon', 'public.sugarbyte_record_purchase(uuid,uuid,text,numeric)', 'execute') then
    raise exception 'Signed-out purchase access';
  end if;

  insert into auth.users(id) values (buyer), (other_buyer), (editor), (list_owner);
  insert into public.sugarbyte_lists(id, title) values (target, 'Gift planning test');
  insert into public.sugarbyte_memberships(list_id, user_id, role, display_name) values
    (target, buyer, 'buyer', 'Buyer A'), (target, other_buyer, 'buyer', 'Buyer B'),
    (target, editor, 'editor', 'Editor'), (target, list_owner, 'owner', 'Owner');
  insert into public.sugarbyte_wishes(id, list_id, source_key, name, collection, price, heart_rank) values
    (invited_gift, target, gen_random_uuid(), 'One', 'Test', 10, 4),
    (offline_gift, target, gen_random_uuid(), 'Two', 'Test', 12, 2),
    (batch_gift, target, gen_random_uuid(), 'Three', 'Test', 8, 1);

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', list_owner::text, true);
  perform public.sugarbyte_assign_gift(target, invited_gift, buyer, null, 'claimed', null, null);
  perform public.sugarbyte_assign_gift(target, offline_gift, null, 'Offline Aunt', 'purchased', 0, null);
  begin
    perform public.sugarbyte_assign_gift(target, invited_gift, other_buyer, null, 'claimed', null, null);
    raise exception 'Stale assignment overwritten';
  exception when serialization_failure then null;
  end;

  perform set_config('request.jwt.claim.sub', buyer::text, true);
  perform public.sugarbyte_record_purchase(target, invited_gift, 'claimed', 13.49);
  if (select paid_total from public.sugarbyte_claim_details where wish_id = invited_gift) is distinct from 13.49
    or (select heart_rank from public.sugarbyte_wishes where id = invited_gift) is distinct from 4 then
    raise exception 'Purchase missing or wish rank changed';
  end if;

  perform set_config('request.jwt.claim.sub', other_buyer::text, true);
  if exists (select 1 from public.sugarbyte_claim_details) then
    raise exception 'Other buyer can see spending';
  end if;
  begin
    perform public.sugarbyte_record_purchase(target, invited_gift, 'purchased', 1);
    raise exception 'Other buyer changed spending';
  exception when serialization_failure then null;
  end;
  begin
    insert into public.sugarbyte_claims(list_id, wish_id) values (target, batch_gift), (target, invited_gift);
    raise exception 'Double claim succeeded';
  exception when unique_violation then null;
  end;
  if exists (select 1 from public.sugarbyte_claims where wish_id = batch_gift) then
    raise exception 'Batch inserted a partial claim';
  end if;

  perform set_config('request.jwt.claim.sub', editor::text, true);
  if exists (select 1 from public.sugarbyte_claim_details) or exists (select 1 from public.sugarbyte_claims) then
    raise exception 'Editor can see gift details';
  end if;
  begin
    perform public.sugarbyte_assign_gift(target, batch_gift, buyer, null, 'claimed', null, null);
    raise exception 'Editor assigned a gift';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sugarbyte_record_purchase(target, invited_gift, 'purchased', 1);
    raise exception 'Editor edited spending';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sugarbyte_owner_dashboard(target);
    raise exception 'Editor can see dashboard';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', list_owner::text, true);
  dashboard := public.sugarbyte_owner_dashboard(target);
  if not dashboard @> '{"gifts":[{"wish":"One","buyer":"Buyer A","paid_total":13.49},{"wish":"Two","offline_name":"Offline Aunt","paid_total":0}]}' then
    raise exception 'Owner summary incorrect';
  end if;
  perform public.sugarbyte_assign_gift(target, offline_gift, other_buyer, null, 'claimed', null,
    jsonb_build_object('buyer_id', list_owner, 'status', 'purchased', 'offline_name', 'Offline Aunt', 'paid_total', 0));
  if exists (select 1 from public.sugarbyte_claim_details where wish_id = offline_gift
    and (offline_name is not null or paid_total is not null)) then
    raise exception 'Reassignment kept stale details';
  end if;
end;
$test$;

rollback;

select 'PASS: purchase cost, owner assignments, duplicate batch rollback and privacy' as result;
