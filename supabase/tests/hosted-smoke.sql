begin;

insert into auth.users (id) values
  ('de728fa9-43b3-4a43-8142-51f32e43aa11'),
  ('de728fa9-43b3-4a43-8142-51f32e43aa12'),
  ('de728fa9-43b3-4a43-8142-51f32e43aa13'),
  ('de728fa9-43b3-4a43-8142-51f32e43aa14');

insert into public.sugarbyte_memberships (list_id, user_id, role) values
  ('2a255a90-63bb-49ee-97fb-87e0dab90101', 'de728fa9-43b3-4a43-8142-51f32e43aa11', 'editor'),
  ('2a255a90-63bb-49ee-97fb-87e0dab90101', 'de728fa9-43b3-4a43-8142-51f32e43aa12', 'buyer'),
  ('2a255a90-63bb-49ee-97fb-87e0dab90101', 'de728fa9-43b3-4a43-8142-51f32e43aa13', 'buyer');

do $test$
declare
  sample_list constant uuid := '2a255a90-63bb-49ee-97fb-87e0dab90101';
  sample_wish constant uuid := '5dc99908-6285-4dd7-bb3a-6f470e0a6101';
  editor constant text := 'de728fa9-43b3-4a43-8142-51f32e43aa11';
  buyer constant text := 'de728fa9-43b3-4a43-8142-51f32e43aa12';
  second_buyer constant text := 'de728fa9-43b3-4a43-8142-51f32e43aa13';
  outsider constant text := 'de728fa9-43b3-4a43-8142-51f32e43aa14';
begin
  if (select count(*) from public.sugarbyte_wishes where list_id = sample_list) <> 3
    or (select count(*) from public.sugarbyte_designs where list_id = sample_list) <> 1 then
    raise exception 'Expected three sample wishes and one sample design';
  end if;
  if has_table_privilege('anon', 'public.sugarbyte_wishes', 'select')
    or has_table_privilege('anon', 'public.sugarbyte_designs', 'select')
    or has_table_privilege('anon', 'public.sugarbyte_claims', 'select')
    or has_function_privilege('anon', 'public.sugarbyte_submit(uuid,jsonb,uuid,jsonb)', 'execute') then
    raise exception 'Signed-out users have access';
  end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', outsider, true);
  if exists (select 1 from public.sugarbyte_wishes where list_id = sample_list)
    or exists (select 1 from public.sugarbyte_designs where list_id = sample_list) then
    raise exception 'Uninvited user can see the sample wishlist';
  end if;

  perform set_config('request.jwt.claim.sub', editor, true);
  perform public.sugarbyte_submit(sample_list,
    '[{"source_key":"cb9a10c0-3c83-452e-a550-8d782df82101","name":"Ribbon arcade charm","collection":"Pin board","heart_rank":3}]');

  perform set_config('request.jwt.claim.sub', buyer, true);
  if (select heart_rank from public.sugarbyte_wishes where id = sample_wish) is distinct from 3
    or not exists (select 1 from public.sugarbyte_designs where list_id = sample_list) then
    raise exception 'Buyer cannot see the editor rank or sample design';
  end if;
  insert into public.sugarbyte_claims (list_id, wish_id) values (sample_list, sample_wish);
  update public.sugarbyte_claims set status = 'purchased' where wish_id = sample_wish;
  if not found then raise exception 'Buyer could not mark their claim purchased'; end if;

  perform set_config('request.jwt.claim.sub', editor, true);
  if exists (select 1 from public.sugarbyte_claims where wish_id = sample_wish) then
    raise exception 'Editor can see the surprise claim';
  end if;
  update public.sugarbyte_claims set status = 'claimed' where wish_id = sample_wish;
  if found then raise exception 'Editor could modify a claim'; end if;

  perform set_config('request.jwt.claim.sub', second_buyer, true);
  begin
    insert into public.sugarbyte_claims (list_id, wish_id) values (sample_list, sample_wish);
    raise exception 'A second buyer could claim the same wish';
  exception when unique_violation then
    null;
  end;
  delete from public.sugarbyte_claims where wish_id = sample_wish;
  if found then raise exception 'Another buyer could release the claim'; end if;

  perform set_config('request.jwt.claim.sub', buyer, true);
  delete from public.sugarbyte_claims where wish_id = sample_wish;
  if not found then raise exception 'Buyer could not release their own claim'; end if;
end;
$test$;

rollback;

select 'PASS: hosted sample, editor rank, buyer actions, surprise privacy, duplicate protection, and outsider isolation' as result;
