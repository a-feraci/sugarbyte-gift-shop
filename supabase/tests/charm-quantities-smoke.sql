begin;

do $test$
declare
  destination uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  first_design uuid := gen_random_uuid();
  bow_key constant uuid := '17ab0000-0000-4000-8000-000000000001';
  bow_wish uuid;
  pieces constant jsonb := '[{"charm":"bow","side":"front","x":29,"y":41},{"charm":"bow","side":"front","x":40,"y":46}]';
begin
  insert into auth.users (id) values (editor_id), (buyer_id);
  insert into public.sugarbyte_lists values (destination, 'Quantity test');
  insert into public.sugarbyte_memberships values
    (destination, editor_id, 'editor'), (destination, buyer_id, 'buyer');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  begin
    perform public.sugarbyte_share_ita_bag(destination, gen_random_uuid(), 'Bad quantity', pieces, '{"bow":0}');
    raise exception 'A zero-copy request was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.sugarbyte_share_ita_bag(destination, first_design, 'Three bows', pieces, '{"bow":3}');
  if (select draft #>> '{bag,quantities,bow}' from public.sugarbyte_designs
      where list_id = destination and source_key = first_design) is distinct from '3' then
    raise exception 'A design did not keep its requested quantity';
  end if;
  select id into strict bow_wish from public.sugarbyte_wishes where source_key = bow_key and quantity = 3;

  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  insert into public.sugarbyte_claims (list_id, wish_id) values (destination, bow_wish);
  if (select price * quantity from public.sugarbyte_wishes where id = bow_wish) is distinct from 24 then
    raise exception 'Buyer order total does not match three copies';
  end if;
  update public.sugarbyte_wishes set heart_rank = 1 where id = bow_wish;
  if found then raise exception 'A buyer changed the rank'; end if;

  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  update public.sugarbyte_wishes set heart_rank = 4 where id = bow_wish;
  if not found then raise exception 'The editor could not update only the rank'; end if;
  perform public.sugarbyte_share_ita_bag(destination, gen_random_uuid(), 'Two bows', pieces, '{}');
  perform public.sugarbyte_share_ita_bag(destination, first_design, 'Three bows', pieces, '{"bow":3}');
  if (select quantity from public.sugarbyte_wishes where id = bow_wish) is distinct from 2
    or (select heart_rank from public.sugarbyte_wishes where id = bow_wish) is distinct from 4 then
    raise exception 'A retry reverted a newer quantity or replaced the heart rank';
  end if;
  if exists (select 1 from public.sugarbyte_claims where wish_id = bow_wish) then
    raise exception 'An editor could see an adult claim';
  end if;
end;
$test$;

rollback;

select 'PASS: quantities, quantity retry, linked buyer total, quick rank, and claim privacy' as result;
