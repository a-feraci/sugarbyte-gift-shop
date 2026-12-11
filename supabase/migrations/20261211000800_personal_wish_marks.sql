begin;

create table public.sugarbyte_personal_wish_marks (
  user_id uuid not null references auth.users(id) on delete cascade,
  list_id uuid not null,
  wish_id uuid not null,
  marked boolean not null,
  primary key (user_id, list_id, wish_id),
  foreign key (list_id, wish_id) references public.sugarbyte_wishes(list_id, id) on delete cascade
);

alter table public.sugarbyte_personal_wish_marks enable row level security;
revoke all on public.sugarbyte_personal_wish_marks from public, anon, authenticated;
grant select, insert, update on public.sugarbyte_personal_wish_marks to authenticated;

create policy sugarbyte_own_editor_marks on public.sugarbyte_personal_wish_marks
  for all to authenticated
  using (user_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) = 'editor')
  with check (user_id = (select auth.uid()) and public.sugarbyte_my_role(list_id) = 'editor');

commit;
