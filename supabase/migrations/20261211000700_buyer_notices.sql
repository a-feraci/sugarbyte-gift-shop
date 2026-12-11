begin;

create table public.sugarbyte_buyer_notices (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.sugarbyte_lists(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  wish_name text not null,
  kind text not null check (kind in ('removed', 'quantity')),
  previous_quantity smallint,
  new_quantity smallint,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index sugarbyte_buyer_notices_unread
  on public.sugarbyte_buyer_notices(buyer_id, list_id, created_at desc) where read_at is null;

alter table public.sugarbyte_buyer_notices enable row level security;
revoke all on public.sugarbyte_buyer_notices from public, anon, authenticated;
grant select on public.sugarbyte_buyer_notices to authenticated;
grant update (read_at) on public.sugarbyte_buyer_notices to authenticated;

create policy sugarbyte_read_own_buyer_notices on public.sugarbyte_buyer_notices
  for select to authenticated using (
    buyer_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) in ('buyer', 'owner')
  );
create policy sugarbyte_mark_own_buyer_notices on public.sugarbyte_buyer_notices
  for update to authenticated using (
    buyer_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) in ('buyer', 'owner')
  );

create function public.sugarbyte_notice_wish_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived and not old.archived then
    insert into public.sugarbyte_buyer_notices(list_id, buyer_id, wish_name, kind)
    select c.list_id, c.buyer_id, new.name, 'removed' from public.sugarbyte_claims c
    where c.list_id = new.list_id and c.wish_id = new.id;
  elsif new.quantity is distinct from old.quantity and not new.archived then
    insert into public.sugarbyte_buyer_notices(list_id, buyer_id, wish_name, kind, previous_quantity, new_quantity)
    select c.list_id, c.buyer_id, new.name, 'quantity', old.quantity, new.quantity from public.sugarbyte_claims c
    where c.list_id = new.list_id and c.wish_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sugarbyte_notice_wish_change() from public, anon, authenticated;
create trigger sugarbyte_notice_wish_change after update of archived, quantity on public.sugarbyte_wishes
  for each row execute function public.sugarbyte_notice_wish_change();

alter table public.sugarbyte_wishes
  add column product_choice text check (char_length(product_choice) between 1 and 240),
  add column product_image_url text check (
    char_length(product_image_url) <= 2048 and product_image_url ~ '^https://[^[:space:]]+$'
  );

create function public.sugarbyte_clear_old_product_details()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.product_url is distinct from old.product_url then
    if new.product_choice is not distinct from old.product_choice then new.product_choice := null; end if;
    if new.product_image_url is not distinct from old.product_image_url then new.product_image_url := null; end if;
  end if;
  return new;
end;
$$;

revoke all on function public.sugarbyte_clear_old_product_details() from public, anon, authenticated;
create trigger sugarbyte_clear_old_product_details before update of product_url on public.sugarbyte_wishes
  for each row execute function public.sugarbyte_clear_old_product_details();

commit;
