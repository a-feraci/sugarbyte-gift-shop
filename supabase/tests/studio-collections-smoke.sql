begin;

do $test$
declare
  destination uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  basket_key uuid := gen_random_uuid();
  bag_key uuid := gen_random_uuid();
  product_key constant uuid := 'bcab0000-0000-4000-8000-000000000101';
  product_wish uuid;
begin
  insert into auth.users (id) values (editor_id), (buyer_id);
  insert into public.sugarbyte_lists values (destination, 'Studio collection test');
  insert into public.sugarbyte_memberships values
    (destination, editor_id, 'editor'), (destination, buyer_id, 'buyer');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if not exists (select name from public.sugarbyte_basket_catalog where id = product_key and 'peppermint' = any(themes))
    or has_column_privilege('authenticated', 'public.sugarbyte_basket_catalog', 'estimate', 'select')
    or has_column_privilege('authenticated', 'public.sugarbyte_basket_catalog', 'product_url', 'select') then
    raise exception 'Seasonal catalog missing or price or URL visible in the studio';
  end if;
  perform public.sugarbyte_share_basket(destination, basket_key, 'Pink Snow', 'peppermint', array['pink'], array[product_key]);
  perform public.sugarbyte_share_ita_bag(destination, bag_key, 'Club bag',
    '[{"charm":"sylveon","side":"front","x":29,"y":41},
      {"charm":"sylveon","side":"front","x":40,"y":46},
      {"charm":"luka","side":"back","x":36,"y":23},
      {"charm":"jirachi","side":"back","x":50,"y":24},
      {"charm":"heart","side":"back","x":64,"y":23}]');
  if (select jsonb_array_length(draft -> 'pieces') from public.sugarbyte_designs
      where list_id = destination and source_key = bag_key) <> 5
    or (select count(*) from public.sugarbyte_wishes where list_id = destination and collection = 'Ita Bag Studio') <> 4 then
    raise exception 'Repeated charms were lost or duplicated in the shopping list';
  end if;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  select id into strict product_wish from public.sugarbyte_wishes
    where list_id = destination and source_key = product_key and price = 15
      and product_url like 'https://flowerknows.co/%';
  insert into public.sugarbyte_claims (list_id, wish_id) values (destination, product_wish);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if exists (select 1 from public.sugarbyte_claims where wish_id = product_wish) then
    raise exception 'The editor could see a gift claim';
  end if;
end;
$test$;

rollback;

select 'PASS: seasonal catalog, private prices, buyer product links and claims, and repeated character charms' as result;
