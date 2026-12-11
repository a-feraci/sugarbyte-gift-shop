begin;

do $test$
declare
  first_list uuid := gen_random_uuid();
  second_list uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  design_id uuid := gen_random_uuid();
  item_id constant uuid := 'bcab0000-0000-4000-8000-000000000001';
  item_wish uuid;
begin
  insert into auth.users (id) values (editor_id), (buyer_id);
  insert into public.sugarbyte_lists values (first_list, 'Basket list one'), (second_list, 'Basket list two');
  insert into public.sugarbyte_memberships values
    (first_list, editor_id, 'editor'), (second_list, editor_id, 'editor'), (second_list, buyer_id, 'buyer');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if not exists (select name from public.sugarbyte_basket_catalog where id = item_id)
    or has_column_privilege('authenticated','public.sugarbyte_basket_catalog','estimate','select') then
    raise exception 'Price-free studio catalog unavailable';
  end if;
  perform public.sugarbyte_share_basket(first_list, design_id, 'Snow day', 'cozy', array['pink'], array[item_id]);
  perform public.sugarbyte_share_basket(second_list, design_id, 'Snow day', 'cozy', array['pink'], array[item_id]);
  perform public.sugarbyte_share_basket(second_list, design_id, 'Snow day', 'cozy', array['pink'], array[item_id]);
  perform public.sugarbyte_share_basket(second_list, gen_random_uuid(), 'Another basket', 'cozy', array['pink'], array[item_id]);
  if (select count(*) from public.sugarbyte_wishes where list_id = second_list and source_key = item_id) <> 1
    or (select count(*) from public.sugarbyte_designs where list_id = second_list) <> 2 then
    raise exception 'Basket item or design retry duplicated records';
  end if;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  select id into strict item_wish from public.sugarbyte_wishes
    where list_id = second_list and source_key = item_id and price = 24;
  insert into public.sugarbyte_claims (list_id, wish_id) values (second_list, item_wish);
  if exists (select id from public.sugarbyte_wishes where list_id = first_list) then
    raise exception 'Buyer could see the other list';
  end if;
  begin
    perform public.sugarbyte_share_basket(second_list, gen_random_uuid(), 'Buyer test', 'cozy', array['pink'], array[item_id]);
    raise exception 'Buyer could use the editor sharing function';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if exists (select wish_id from public.sugarbyte_claims where wish_id = item_wish) then
    raise exception 'Editor could see a basket claim';
  end if;
end;
$test$;

rollback;

select 'PASS: price-free catalog, two destinations, shared claim identity, and editor claim privacy' as result;
