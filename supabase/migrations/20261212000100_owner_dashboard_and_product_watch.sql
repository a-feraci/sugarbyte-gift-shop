begin;

create function public.sugarbyte_owner_dashboard(target_list uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  family jsonb;
  gifts jsonb;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'owner' then
    raise exception 'Owner access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'name', member.display_name, 'email', account.email,
    'signed_in', account.last_sign_in_at is not null
  ) order by coalesce(member.display_name, account.email)), '[]'::jsonb)
  into family
  from public.sugarbyte_memberships member
  join auth.users account on account.id = member.user_id
  where member.list_id = target_list and member.role = 'buyer';

  select coalesce(jsonb_agg(jsonb_build_object(
    'wish', wish.name, 'status', claim.status, 'quantity', wish.quantity,
    'buyer', coalesce(member.display_name, account.email, 'Former buyer'),
    'received', received.wish_id is not null, 'archived', wish.archived
  ) order by wish.name), '[]'::jsonb)
  into gifts
  from public.sugarbyte_claims claim
  join public.sugarbyte_wishes wish on (wish.list_id, wish.id) = (claim.list_id, claim.wish_id)
  left join public.sugarbyte_memberships member
    on member.list_id = claim.list_id and member.user_id = claim.buyer_id
  left join auth.users account on account.id = member.user_id
  left join public.sugarbyte_received_wishes(target_list) received on received.wish_id = wish.id
  where claim.list_id = target_list;

  return jsonb_build_object('family', family, 'gifts', gifts);
end;
$$;

revoke all on function public.sugarbyte_owner_dashboard(uuid) from public, anon, authenticated;
grant execute on function public.sugarbyte_owner_dashboard(uuid) to authenticated;

create table public.sugarbyte_product_watch (
  list_id uuid not null,
  wish_id uuid not null,
  availability text not null check (availability in ('available', 'sold_out', 'broken', 'watching')),
  backup_url text check (char_length(backup_url) <= 2048 and backup_url ~* '^https?://[^[:space:]]+$'),
  checked_price numeric(10, 2) check (checked_price between 0 and 99999999.99),
  checked_at timestamptz not null default now(),
  primary key (list_id, wish_id),
  foreign key (list_id, wish_id) references public.sugarbyte_wishes(list_id, id) on delete cascade
);

alter table public.sugarbyte_product_watch enable row level security;
revoke all on public.sugarbyte_product_watch from public, anon, authenticated;
grant select on public.sugarbyte_product_watch to authenticated;

create policy sugarbyte_adult_product_watch on public.sugarbyte_product_watch
  for select to authenticated using (public.sugarbyte_my_role(list_id) in ('owner', 'buyer'));

create function public.sugarbyte_save_product_check(
  target_list uuid, target_wish uuid, availability_state text,
  observed_price numeric, alternate_url text
)
returns public.sugarbyte_product_watch
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.sugarbyte_product_watch;
begin
  if coalesce(public.sugarbyte_my_role(target_list), '') not in ('owner', 'buyer') then
    raise exception 'Buyer access required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.sugarbyte_wishes as wish
    where (wish.list_id, wish.id) = (target_list, target_wish) and not wish.archived
  ) then
    raise exception 'Active wish not found' using errcode = '22023';
  end if;

  insert into public.sugarbyte_product_watch
    (list_id, wish_id, availability, checked_price, backup_url)
  values (target_list, target_wish, availability_state, observed_price, nullif(btrim(alternate_url), ''))
  on conflict (list_id, wish_id) do update set availability = excluded.availability,
    checked_price = excluded.checked_price, backup_url = excluded.backup_url, checked_at = now()
  returning * into saved;
  return saved;
end;
$$;

revoke all on function public.sugarbyte_save_product_check(uuid, uuid, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.sugarbyte_save_product_check(uuid, uuid, text, numeric, text)
  to authenticated;

commit;
