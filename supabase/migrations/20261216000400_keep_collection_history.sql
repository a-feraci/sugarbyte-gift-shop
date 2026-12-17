begin;

-- A confirmed gift is in the collection and should stay in the buyer's history.
create or replace function public.sugarbyte_expire_reservations()
returns void language sql security definer set search_path = '' as $$
  delete from public.sugarbyte_claims claim
  where claim.status = 'claimed' and claim.reserved_until <= statement_timestamp()
    and not exists (
      select 1 from public.sugarbyte_personal_wish_marks mark
      join public.sugarbyte_memberships member
        on member.list_id = mark.list_id and member.user_id = mark.user_id and member.role in ('owner', 'editor')
      where mark.list_id = claim.list_id and mark.wish_id = claim.wish_id and mark.marked
    );
$$;

create or replace function public.sugarbyte_notice_received_wish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.marked = new.marked then return new; end if;

  if exists (
    select 1 from public.sugarbyte_personal_wish_marks m
    join public.sugarbyte_memberships e on e.list_id = m.list_id and e.user_id = m.user_id and e.role in ('owner', 'editor')
    where m.list_id = new.list_id and m.wish_id = new.wish_id and m.user_id <> new.user_id and m.marked
  ) then
    return new;
  end if;

  if new.marked then
    insert into public.sugarbyte_buyer_notices(list_id, buyer_id, wish_id, wish_name, kind)
    select c.list_id, c.buyer_id, c.wish_id, w.name, 'received'
    from public.sugarbyte_claims c
    join public.sugarbyte_wishes w on w.list_id = c.list_id and w.id = c.wish_id
    where c.list_id = new.list_id and c.wish_id = new.wish_id and not w.archived
    on conflict do nothing;
  else
    update public.sugarbyte_buyer_notices
    set read_at = now()
    where list_id = new.list_id and wish_id = new.wish_id and kind = 'received' and read_at is null;
  end if;
  return new;
end;
$$;

commit;
