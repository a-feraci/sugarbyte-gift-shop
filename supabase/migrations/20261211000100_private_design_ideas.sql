begin;

create table public.sugarbyte_design_ideas (
  id uuid primary key,
  list_id uuid not null references public.sugarbyte_lists(id) on delete cascade,
  submitted_by uuid default auth.uid() references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  kind text not null check (kind in ('bag', 'basket')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  theme text not null check (char_length(theme) <= 100),
  items text not null check (char_length(btrim(items)) between 1 and 800)
);

create index sugarbyte_design_ideas_list_idx
  on public.sugarbyte_design_ideas(list_id, kind, submitted_at desc);

alter table public.sugarbyte_design_ideas enable row level security;
revoke all on public.sugarbyte_design_ideas from public, anon, authenticated;
grant select (id, list_id, submitted_at, kind, title, theme, items) on public.sugarbyte_design_ideas to authenticated;
grant insert (id, list_id, kind, title, theme, items) on public.sugarbyte_design_ideas to authenticated;

create policy sugarbyte_members_read_design_ideas on public.sugarbyte_design_ideas
  for select to authenticated using (public.sugarbyte_my_role(list_id) is not null);

create policy sugarbyte_adults_share_design_ideas on public.sugarbyte_design_ideas
  for insert to authenticated with check (
    public.sugarbyte_my_role(list_id) in ('owner', 'buyer')
    and submitted_by = (select auth.uid())
  );

commit;
