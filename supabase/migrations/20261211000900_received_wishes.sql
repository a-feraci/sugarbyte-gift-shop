begin;

create function public.sugarbyte_received_wishes(target_list uuid, target_wish uuid default null)
returns table(wish_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct mark.wish_id
  from public.sugarbyte_personal_wish_marks as mark
  join public.sugarbyte_memberships as editor
    on editor.list_id = mark.list_id and editor.user_id = mark.user_id and editor.role = 'editor'
  where mark.list_id = target_list
    and (target_wish is null or mark.wish_id = target_wish)
    and mark.marked
    and public.sugarbyte_my_role(target_list) in ('buyer', 'owner');
$$;

revoke all on function public.sugarbyte_received_wishes(uuid, uuid) from public, anon, authenticated;
grant execute on function public.sugarbyte_received_wishes(uuid, uuid) to authenticated;

create policy sugarbyte_skip_received_wishes on public.sugarbyte_claims
  as restrictive for insert to authenticated with check (
    not exists (
      select 1 from public.sugarbyte_received_wishes(sugarbyte_claims.list_id, sugarbyte_claims.wish_id)
    )
  );

commit;
