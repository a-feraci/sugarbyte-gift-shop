begin;

do $test$
declare
  list_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  other_buyer uuid := gen_random_uuid();
  buyer_wish uuid := gen_random_uuid();
  unclaimed_wish uuid := gen_random_uuid();
begin
  insert into auth.users (id) values (editor_id), (buyer_id), (other_buyer);
  insert into public.sugarbyte_lists values (list_id, 'Notice test list');
  insert into public.sugarbyte_memberships values
    (list_id, editor_id, 'editor'), (list_id, buyer_id, 'buyer'), (list_id, other_buyer, 'buyer');
  insert into public.sugarbyte_wishes (id, list_id, source_key, name, collection, product_url, product_choice, product_image_url)
    values (buyer_wish, list_id, gen_random_uuid(), 'Bow', 'Test', 'https://example.com/old', 'Old bow', 'https://example.com/old.png'),
      (unclaimed_wish, list_id, gen_random_uuid(), 'Cookie', 'Test', null, null, null);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  insert into public.sugarbyte_claims (list_id, wish_id) values (list_id, buyer_wish);

  reset role;
  update public.sugarbyte_wishes w set quantity = 3 where w.id in (buyer_wish, unclaimed_wish);
  update public.sugarbyte_wishes w set quantity = 3 where w.id = buyer_wish;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  update public.sugarbyte_wishes w set archived = true, product_url = 'https://example.com/new' where w.id = buyer_wish;
  if exists (select 1 from public.sugarbyte_buyer_notices) or exists (select 1 from public.sugarbyte_claims) then
    raise exception 'The editor could see notices or claims';
  end if;
  if exists (select 1 from public.sugarbyte_wishes w where w.id = buyer_wish
      and (w.product_choice is not null or w.product_image_url is not null)) then
    raise exception 'A replaced product link retained the old photo or title';
  end if;

  perform set_config('request.jwt.claim.sub', other_buyer::text, true);
  if exists (select 1 from public.sugarbyte_buyer_notices) then
    raise exception 'A different buyer could see the notices';
  end if;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  if (select count(*) from public.sugarbyte_buyer_notices where read_at is null) <> 2
    or not exists (select 1 from public.sugarbyte_buyer_notices
      where kind = 'quantity' and previous_quantity = 1 and new_quantity = 3)
    or not exists (select 1 from public.sugarbyte_buyer_notices where kind = 'removed')
    or not exists (select 1 from public.sugarbyte_claims where wish_id = buyer_wish) then
    raise exception 'Expected one removal and one quantity notice for the original claimant';
  end if;
  update public.sugarbyte_buyer_notices set read_at = now() where kind = 'removed';
  if (select count(*) from public.sugarbyte_buyer_notices where read_at is null) <> 1 then
    raise exception 'Buyer could not mark a notice read';
  end if;
end;
$test$;

rollback;

select 'PASS: correctly scoped buyer notices, claim preservation, and stale product detail removal' as result;
