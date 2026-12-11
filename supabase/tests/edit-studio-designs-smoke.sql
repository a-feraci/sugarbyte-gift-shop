begin;

do $test$
declare
  destination uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  other_editor uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  basket_key uuid := gen_random_uuid();
  bag_key uuid := gen_random_uuid();
  first_item constant uuid := 'bcab0000-0000-4000-8000-000000000101';
  second_item constant uuid := 'bcab0000-0000-4000-8000-000000000103';
  original_basket uuid;
  original_bag uuid;
  claimed_wish uuid;
  revised_at timestamptz;
  change_set jsonb := jsonb_build_object('basket_name','Peppermint edit','theme_key','peppermint',
    'palette',array['pink'],'item_keys',array[second_item]);
begin
  insert into auth.users (id) values (editor_id), (other_editor), (buyer_id);
  insert into public.sugarbyte_lists values (destination, 'Studio edits test');
  insert into public.sugarbyte_memberships values
    (destination, editor_id, 'editor'), (destination, other_editor, 'editor'), (destination, buyer_id, 'buyer');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  perform public.sugarbyte_share_basket(destination, basket_key, 'Pink Snow', 'peppermint', array['pink'], array[first_item]);
  perform public.sugarbyte_share_ita_bag(destination, bag_key, 'Club bag',
    '[{"charm":"sylveon","side":"front","x":29,"y":41}]', '{"sylveon":2}');
  select id into strict original_basket from public.sugarbyte_designs where source_key = basket_key;
  select id into strict original_bag from public.sugarbyte_designs where source_key = bag_key;
  select id into strict claimed_wish from public.sugarbyte_wishes where source_key = first_item;

  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  insert into public.sugarbyte_claims (list_id, wish_id) values (destination, claimed_wish);
  perform set_config('request.jwt.claim.sub', other_editor::text, true);
  begin
    perform public.sugarbyte_update_studio_design(destination, original_basket, null, 'studio', change_set);
    raise exception 'Another editor changed the original design';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  revised_at := public.sugarbyte_update_studio_design(destination, original_basket, null, 'studio', change_set);
  perform public.sugarbyte_update_studio_design(destination, original_bag, null, 'ita',
    '{"bag_name":"Club bag edited","placements":[{"charm":"sylveon","side":"front","x":29,"y":41}],"copy_counts":{"sylveon":3}}');
  if (select count(*) from public.sugarbyte_designs where list_id = destination) <> 2
    or (select draft #>> '{basket,name}' from public.sugarbyte_designs where id = original_basket) is distinct from 'Peppermint edit'
    or (select draft #>> '{bag,quantities,sylveon}' from public.sugarbyte_designs where id = original_bag) is distinct from '3'
    or not (select archived from public.sugarbyte_wishes where id = claimed_wish) then
    raise exception 'Studio update duplicated the design or did not update its wish list';
  end if;
  begin
    perform public.sugarbyte_update_studio_design(destination, original_basket, null, 'studio', change_set);
    raise exception 'Stale edit overwrote the current design';
  exception when serialization_failure then null;
  end;
  if exists (select wish_id from public.sugarbyte_claims where wish_id = claimed_wish) then
    raise exception 'Editor could see the claim';
  end if;

  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  if not exists (select wish_id from public.sugarbyte_claims where wish_id = claimed_wish) then
    raise exception 'The original claim was lost after editing';
  end if;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  perform public.sugarbyte_share_basket(destination, basket_key, 'Old retry', 'peppermint', array['pink'], array[first_item]);
  if not (select archived from public.sugarbyte_wishes where id = claimed_wish) then
    raise exception 'A retry resurrected an item removed from a design';
  end if;
  perform public.sugarbyte_share_basket(destination, gen_random_uuid(), 'Fresh basket', 'peppermint', array['pink'], array[first_item]);
  if (select archived from public.sugarbyte_wishes where id = claimed_wish) then
    raise exception 'Restoring a design item did not restore its original wish';
  end if;
end;
$test$;

rollback;

select 'PASS: in-place bag and basket updates, author permission, stale edit protection, and preserved gift claims' as result;
