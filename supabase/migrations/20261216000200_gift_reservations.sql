begin;

alter table public.sugarbyte_claims
  add column reserved_until timestamptz,
  add column reservation_id uuid,
  add column reminder_sent_at timestamptz,
  add column reminder_attempted_at timestamptz;

-- Older claims have no creation date. Give those shoppers a full week from rollout.
update public.sugarbyte_claims
set reserved_until = statement_timestamp() + interval '168 hours', reservation_id = gen_random_uuid()
where status = 'claimed';

create function public.sugarbyte_set_reservation_deadline()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'claimed' and (
    tg_op = 'INSERT' or old.status <> 'claimed' or old.buyer_id <> new.buyer_id
    or old.is_offline <> new.is_offline
  ) then
    new.reserved_until := statement_timestamp() + interval '168 hours';
    new.reservation_id := gen_random_uuid();
    new.reminder_sent_at := null;
    new.reminder_attempted_at := null;
  elsif new.status = 'purchased' then
    new.reserved_until := null;
  end if;
  return new;
end;
$$;

revoke all on function public.sugarbyte_set_reservation_deadline() from public, anon, authenticated;
create trigger sugarbyte_set_reservation_deadline
before insert or update of status, buyer_id, is_offline on public.sugarbyte_claims
for each row execute function public.sugarbyte_set_reservation_deadline();

create index sugarbyte_reservation_deadline_idx on public.sugarbyte_claims(reserved_until)
where status = 'claimed';

create function public.sugarbyte_expire_reservations()
returns void language sql security definer set search_path = '' as $$
  delete from public.sugarbyte_claims
  where status = 'claimed' and reserved_until <= statement_timestamp();
$$;

revoke all on function public.sugarbyte_expire_reservations() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('sugarbyte-release-expired-reservations', '* * * * *',
  'select public.sugarbyte_expire_reservations()');

create or replace function public.sugarbyte_received_wishes(target_list uuid, target_wish uuid default null)
returns table(wish_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct mark.wish_id
  from public.sugarbyte_personal_wish_marks as mark
  join public.sugarbyte_memberships as member
    on member.list_id = mark.list_id and member.user_id = mark.user_id and member.role in ('editor', 'owner')
  where mark.list_id = target_list
    and (target_wish is null or mark.wish_id = target_wish)
    and mark.marked
    and public.sugarbyte_my_role(target_list) in ('buyer', 'owner');
$$;

create policy sugarbyte_owner_collection_marks on public.sugarbyte_personal_wish_marks
  for all to authenticated
  using (user_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) = 'owner')
  with check (user_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) = 'owner');

create function public.sugarbyte_take_reservation_reminders()
returns table(reservation_id uuid, email text, wish_name text, list_title text, reserved_until timestamptz)
language sql security definer set search_path = '' as $$
  with due as (
    select c.wish_id, u.email::text, w.name, l.title
    from public.sugarbyte_claims c
    join public.sugarbyte_wishes w on w.id = c.wish_id
    join public.sugarbyte_lists l on l.id = c.list_id
    join public.sugarbyte_memberships b on b.list_id = c.list_id and b.user_id = c.buyer_id
    join auth.users u on u.id = c.buyer_id
    where c.status = 'claimed' and not c.is_offline and not w.archived
      and b.role in ('owner', 'buyer') and u.email_confirmed_at is not null and u.email is not null
      and c.reserved_until > statement_timestamp()
      and c.reserved_until <= statement_timestamp() + interval '24 hours'
      and c.reminder_sent_at is null
      and (c.reminder_attempted_at is null or c.reminder_attempted_at < statement_timestamp() - interval '30 minutes')
      and not exists (
        select 1 from public.sugarbyte_personal_wish_marks m
        join public.sugarbyte_memberships member
          on member.user_id = m.user_id and member.list_id = m.list_id and member.role in ('owner', 'editor')
        where m.list_id = c.list_id and m.wish_id = c.wish_id and m.marked
      )
    order by c.reserved_until
    limit 20
    for update of c skip locked
  )
  update public.sugarbyte_claims c
  set reminder_attempted_at = statement_timestamp()
  from due
  where c.wish_id = due.wish_id
  returning c.reservation_id, due.email, due.name, due.title, c.reserved_until;
$$;

create function public.sugarbyte_finish_reservation_reminder(target_reservation uuid)
returns void language sql security definer set search_path = '' as $$
  update public.sugarbyte_claims
  set reminder_sent_at = statement_timestamp()
  where reservation_id = target_reservation and status = 'claimed';
$$;

revoke all on function public.sugarbyte_take_reservation_reminders(),
  public.sugarbyte_finish_reservation_reminder(uuid) from public, anon, authenticated;
grant execute on function public.sugarbyte_take_reservation_reminders(),
  public.sugarbyte_finish_reservation_reminder(uuid) to service_role;

commit;
