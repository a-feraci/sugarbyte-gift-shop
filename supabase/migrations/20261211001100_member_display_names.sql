begin;

alter table public.sugarbyte_memberships
  add column display_name text check (char_length(btrim(display_name)) between 1 and 80);

commit;
