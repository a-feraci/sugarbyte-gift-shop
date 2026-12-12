begin;

do $test$
declare
  target uuid := gen_random_uuid();
  other_list uuid := gen_random_uuid();
  gift uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  dashboard jsonb;
  saved public.sugarbyte_product_watch;
begin
  if has_function_privilege('anon', 'public.sugarbyte_owner_dashboard(uuid)', 'execute')
    or has_function_privilege('anon', 'public.sugarbyte_save_product_check(uuid,uuid,text,numeric,text)', 'execute')
    or has_table_privilege('anon', 'public.sugarbyte_product_watch', 'select') then
    raise exception 'Signed-out access';
  end if;
  insert into auth.users (id, email, last_sign_in_at)
  values (owner_id, 'owner@example.invalid', now()), (buyer_id, 'buyer@example.invalid', now()),
    (editor_id, 'editor@example.invalid', null);
  insert into public.sugarbyte_lists (id, title) values (target, 'Dashboard test'), (other_list, 'Separate list');
  insert into public.sugarbyte_memberships (list_id, user_id, role, display_name)
  values (target, owner_id, 'owner', 'Gift guardian'), (target, buyer_id, 'buyer', 'Gift giver'),
    (target, editor_id, 'editor', 'Wish editor');
  insert into public.sugarbyte_wishes (id, list_id, source_key, name, collection, heart_rank)
  values (gift, target, gen_random_uuid(), 'Ribbon charm', 'Charms', 4);

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  insert into public.sugarbyte_claims (list_id, wish_id) values (target, gift);
  update public.sugarbyte_claims set status = 'purchased' where wish_id = gift;
  select * into saved from public.sugarbyte_save_product_check(target, gift, 'sold_out', 12.50, 'https://example.invalid/backup');
  if saved.backup_url is distinct from 'https://example.invalid/backup' or saved.checked_price is distinct from 12.50
    or (select heart_rank from public.sugarbyte_wishes where id = gift) is distinct from 4
    or (select status from public.sugarbyte_claims where wish_id = gift) is distinct from 'purchased' then
    raise exception 'Product check failed or changed wish/claim';
  end if;
  begin
    perform public.sugarbyte_owner_dashboard(target);
    raise exception 'Buyer could read owner dashboard';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if exists (select 1 from public.sugarbyte_product_watch where list_id = target)
    or exists (select 1 from public.sugarbyte_claims where list_id = target) then
    raise exception 'Editor could read a surprise';
  end if;
  begin
    perform public.sugarbyte_owner_dashboard(target);
    raise exception 'Editor could read owner dashboard';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sugarbyte_save_product_check(target, gift, 'available', 10, null);
    raise exception 'Editor could update buyer watchlist';
  exception when insufficient_privilege then null;
  end;

  insert into public.sugarbyte_personal_wish_marks (list_id, wish_id, user_id, marked)
  values (target, gift, editor_id, true);

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  dashboard := public.sugarbyte_owner_dashboard(target);
  if not dashboard @> '{"family":[{"name":"Gift giver","signed_in":true}],"gifts":[{"wish":"Ribbon charm","buyer":"Gift giver","status":"purchased","received":true}]}'
    or jsonb_array_length(dashboard -> 'family') <> 1 then
    raise exception 'Owner could not see the correct buyer and gift';
  end if;
  begin
    perform public.sugarbyte_owner_dashboard(other_list);
    raise exception 'Owner could read a separate wishlist';
  exception when insufficient_privilege then null;
  end;
end;
$test$;

rollback;

select 'PASS: owner dashboard, role and list isolation, and non-destructive product checks' as result;
