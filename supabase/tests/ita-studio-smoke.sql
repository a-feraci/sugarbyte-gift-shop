begin;

do $test$
declare
  family_id uuid := gen_random_uuid();
  second_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  design_key uuid := gen_random_uuid();
  bow_key constant uuid := '17ab0000-0000-4000-8000-000000000001';
  bow_wish uuid;
  placed constant jsonb := '[{"charm":"bow","side":"front","x":40,"y":46}]';
begin
  insert into auth.users (id) values (editor_id), (buyer_id);
  insert into public.sugarbyte_lists values (family_id, 'Test family'), (second_id, 'Second test list');
  insert into public.sugarbyte_memberships values
    (family_id, editor_id, 'editor'), (second_id, editor_id, 'editor'), (family_id, buyer_id, 'buyer');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  begin
    perform public.sugarbyte_share_ita_bag(family_id, gen_random_uuid(), 'Corner',
      '[{"charm":"bow","side":"front","x":10,"y":15}]');
    raise exception 'A charm was placed over a reserved character corner';
  exception when invalid_parameter_value then null;
  end;
  perform public.sugarbyte_share_ita_bag(family_id, design_key, 'First bag', placed);
  perform public.sugarbyte_share_ita_bag(second_id, design_key, 'First bag', placed);
  perform public.sugarbyte_share_ita_bag(family_id, design_key, 'First bag', placed);
  perform public.sugarbyte_share_ita_bag(family_id, gen_random_uuid(), 'Second bag', placed);
  if (select count(*) from public.sugarbyte_designs where list_id = family_id) <> 2
    or (select count(*) from public.sugarbyte_wishes where list_id = family_id) <> 1
    or exists (select 1 from public.sugarbyte_designs d
      where d.list_id = family_id and d.draft #>> '{pieces,0,source_key}' is distinct from bow_key::text) then
    raise exception 'The shared designs did not reuse the same charm wish';
  end if;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  select id into strict bow_wish from public.sugarbyte_wishes where source_key = bow_key and price = 8;
  insert into public.sugarbyte_claims (list_id, wish_id) values (family_id, bow_wish);
  begin
    perform public.sugarbyte_share_ita_bag(family_id, gen_random_uuid(), 'Buyer bag', placed);
    raise exception 'Buyer could publish to the editor studio';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if exists (select 1 from public.sugarbyte_claims where wish_id = bow_wish) then
    raise exception 'The editor could see a gift claim';
  end if;
end;
$test$;

rollback;

select 'PASS: reserved corners, two bag destinations, shared charm estimate and claim, and editor privacy' as result;
