begin;

alter table public.sugarbyte_claims add column is_offline boolean not null default false;

create table public.sugarbyte_claim_details (
  wish_id uuid primary key references public.sugarbyte_claims(wish_id) on delete cascade,
  offline_name text check (char_length(btrim(offline_name)) between 1 and 80),
  paid_total numeric(10,2) check (paid_total between 0 and 99999999.99)
);

alter table public.sugarbyte_claim_details enable row level security;
revoke all on public.sugarbyte_claim_details from public, anon, authenticated;
grant select on public.sugarbyte_claim_details to authenticated;

create policy sugarbyte_read_own_purchase_details on public.sugarbyte_claim_details
  for select to authenticated using (
    exists (
      select 1 from public.sugarbyte_claims c where c.wish_id = sugarbyte_claim_details.wish_id
        and (public.sugarbyte_my_role(c.list_id) = 'owner'
          or (not c.is_offline and c.buyer_id = (select auth.uid())
            and public.sugarbyte_my_role(c.list_id) = 'buyer'))
    )
  );

create function public.sugarbyte_reset_claim_details()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (old.buyer_id, old.is_offline) is distinct from (new.buyer_id, new.is_offline) then
    delete from public.sugarbyte_claim_details where wish_id = new.wish_id;
  elsif old.status = 'purchased' and new.status = 'claimed' then
    update public.sugarbyte_claim_details set paid_total = null where wish_id = new.wish_id;
  end if;
  return new;
end;
$$;
revoke all on function public.sugarbyte_reset_claim_details() from public, anon, authenticated;
create trigger sugarbyte_reset_claim_details after update of buyer_id, is_offline, status
  on public.sugarbyte_claims for each row execute function public.sugarbyte_reset_claim_details();

create function public.sugarbyte_record_purchase(
  target_list uuid, target_wish uuid, expected_status text, amount_paid numeric
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(public.sugarbyte_my_role(target_list), '') not in ('owner', 'buyer') then
    raise exception 'Buyer access required' using errcode = '42501';
  end if;

  update public.sugarbyte_claims
  set status = 'purchased'
  where list_id = target_list and wish_id = target_wish and buyer_id = (select auth.uid())
    and not is_offline and status = expected_status;
  if not found then raise exception 'Your gift claim changed' using errcode = '40001'; end if;

  insert into public.sugarbyte_claim_details (wish_id, paid_total) values (target_wish, amount_paid)
  on conflict (wish_id) do update set paid_total = excluded.paid_total;
end;
$$;
revoke all on function public.sugarbyte_record_purchase(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.sugarbyte_record_purchase(uuid, uuid, text, numeric) to authenticated;

create function public.sugarbyte_assign_gift(
  target_list uuid, target_wish uuid, assigned_buyer uuid, offline_buyer text,
  gift_status text, amount_paid numeric, expected_claim jsonb
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_claim public.sugarbyte_claims;
  details public.sugarbyte_claim_details;
  actual_claim jsonb;
  called_by uuid := (select auth.uid());
  offline_label text := nullif(btrim(offline_buyer), '');
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'owner' then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if (assigned_buyer is null) = (offline_label is null)
    or (assigned_buyer is not null and not exists (
      select 1 from public.sugarbyte_memberships m where list_id = target_list and user_id = assigned_buyer
      and role in ('buyer', 'owner')
    )) then raise exception 'Choose a buyer or enter an offline name' using errcode = '22023'; end if;

  perform 1 from public.sugarbyte_wishes
    where list_id = target_list and id = target_wish and not archived for update;
  if not found then raise exception 'Active wish not found' using errcode = '22023'; end if;

  select * into current_claim from public.sugarbyte_claims
    where list_id = target_list and wish_id = target_wish for update;
  if found then
    select * into details from public.sugarbyte_claim_details where wish_id = target_wish;
    actual_claim := jsonb_build_object('buyer_id', current_claim.buyer_id, 'status', current_claim.status,
      'offline_name', details.offline_name, 'paid_total', details.paid_total);
  end if;
  if actual_claim is distinct from expected_claim then raise exception 'Gift assignment changed' using errcode = '40001'; end if;
  if gift_status = 'claimed' and exists (select 1 from public.sugarbyte_received_wishes(target_list, target_wish)) then
    raise exception 'This gift was already received' using errcode = '22023';
  end if;

  if actual_claim is null then
    insert into public.sugarbyte_claims (list_id, wish_id, buyer_id, status, is_offline)
    values (target_list, target_wish, coalesce(assigned_buyer, called_by), gift_status, offline_label is not null);
  else
    update public.sugarbyte_claims set buyer_id = coalesce(assigned_buyer, called_by),
      status = gift_status, is_offline = offline_label is not null where wish_id = target_wish;
  end if;
  insert into public.sugarbyte_claim_details (wish_id, offline_name, paid_total)
  values (target_wish, offline_label, case when gift_status = 'purchased' then amount_paid end)
  on conflict (wish_id) do update set offline_name = excluded.offline_name, paid_total = excluded.paid_total;
end;
$$;
revoke all on function public.sugarbyte_assign_gift(uuid, uuid, uuid, text, text, numeric, jsonb)
  from public, anon, authenticated;
grant execute on function public.sugarbyte_assign_gift(uuid, uuid, uuid, text, text, numeric, jsonb) to authenticated;

create or replace function public.sugarbyte_owner_dashboard(target_list uuid)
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
    'buyer_id', member.user_id, 'name', member.display_name, 'email', account.email,
    'signed_in', account.last_sign_in_at is not null
  ) order by coalesce(member.display_name, account.email)), '[]'::jsonb)
  into family
  from public.sugarbyte_memberships member
  join auth.users account on account.id = member.user_id
  where member.list_id = target_list and member.role = 'buyer';

  select coalesce(jsonb_agg(jsonb_build_object(
    'wish', wish.name, 'status', claim.status, 'quantity', wish.quantity, 'price', wish.price,
    'wish_id', wish.id, 'buyer_id', claim.buyer_id, 'paid_total', details.paid_total,
    'offline_name', details.offline_name,
    'buyer', coalesce(details.offline_name, member.display_name, account.email, 'Former buyer'),
    'received', received.wish_id is not null, 'archived', wish.archived
  ) order by wish.name), '[]'::jsonb)
  into gifts
  from public.sugarbyte_claims claim
  join public.sugarbyte_wishes wish on (wish.list_id, wish.id) = (claim.list_id, claim.wish_id)
  left join public.sugarbyte_memberships member
    on member.list_id = claim.list_id and member.user_id = claim.buyer_id
  left join public.sugarbyte_claim_details details on details.wish_id = wish.id
  left join auth.users account on account.id = member.user_id
  left join public.sugarbyte_received_wishes(target_list) received on received.wish_id = wish.id
  where claim.list_id = target_list;

  return jsonb_build_object('family', family, 'gifts', gifts);
end;
$$;

commit;
