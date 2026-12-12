begin;

alter table public.sugarbyte_buyer_notices
  add column wish_id uuid,
  drop constraint sugarbyte_buyer_notices_kind_check,
  add constraint sugarbyte_buyer_notices_kind_check check (kind in ('removed', 'quantity', 'received'));

create unique index sugarbyte_buyer_notices_unread_received
  on public.sugarbyte_buyer_notices(list_id, buyer_id, wish_id)
  where kind = 'received' and read_at is null;

create function public.sugarbyte_notice_received_wish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.marked = new.marked then return new; end if;

  if exists (
    select 1 from public.sugarbyte_personal_wish_marks m
    join public.sugarbyte_memberships e on e.list_id = m.list_id and e.user_id = m.user_id and e.role = 'editor'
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

revoke all on function public.sugarbyte_notice_received_wish() from public, anon, authenticated;
create trigger sugarbyte_notice_received_wish
  after insert or update of marked on public.sugarbyte_personal_wish_marks
  for each row execute function public.sugarbyte_notice_received_wish();

insert into public.sugarbyte_buyer_notices(list_id, buyer_id, wish_id, wish_name, kind)
select c.list_id, c.buyer_id, c.wish_id, w.name, 'received'
from public.sugarbyte_claims c
join public.sugarbyte_wishes w on w.list_id = c.list_id and w.id = c.wish_id
where not w.archived and exists (
  select 1 from public.sugarbyte_personal_wish_marks m
  join public.sugarbyte_memberships e on e.list_id = m.list_id and e.user_id = m.user_id and e.role = 'editor'
  where m.list_id = c.list_id and m.wish_id = c.wish_id and m.marked
)
on conflict do nothing;

commit;
