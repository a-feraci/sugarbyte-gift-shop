begin;

create table public.sugarbyte_basket_catalog (
  id uuid primary key,
  name text not null,
  emoji text not null,
  themes text[] not null,
  colors text[] not null,
  estimate numeric(10, 2) not null check (estimate >= 0)
);

insert into public.sugarbyte_basket_catalog values
  ('bcab0000-0000-4000-8000-000000000001', 'Fleece blanket', '☁️', '{cozy}', '{pink,lilac,cream}', 24),
  ('bcab0000-0000-4000-8000-000000000002', 'Fuzzy slipper socks', '🧦', '{cozy,spa}', '{pink,blue,cream}', 10),
  ('bcab0000-0000-4000-8000-000000000003', 'Cocoa mix', '🍫', '{cozy,cafe}', '{cream,lemon}', 7),
  ('bcab0000-0000-4000-8000-000000000004', 'Star mug', '☕', '{cozy,cafe}', '{blue,lilac,lemon}', 12),
  ('bcab0000-0000-4000-8000-000000000005', 'Mini marshmallows', '🍡', '{cafe}', '{pink,cream}', 4),
  ('bcab0000-0000-4000-8000-000000000006', 'Cookie tin', '🍪', '{cafe}', '{pink,blue,lemon}', 10),
  ('bcab0000-0000-4000-8000-000000000007', 'Bow headband', '🎀', '{spa}', '{pink,lilac,cream}', 8),
  ('bcab0000-0000-4000-8000-000000000008', 'Soft sleep mask', '🌙', '{cozy,spa}', '{blue,lilac,lemon}', 9),
  ('bcab0000-0000-4000-8000-000000000009', 'Mini hand cream', '🫧', '{spa}', '{pink,blue,cream,lemon}', 6),
  ('bcab0000-0000-4000-8000-000000000010', 'Pocket sketchbook', '📔', '{craft}', '{pink,blue,cream}', 9),
  ('bcab0000-0000-4000-8000-000000000011', 'Pastel gel pens', '🖊️', '{craft}', '{pink,lilac,blue,lemon}', 11),
  ('bcab0000-0000-4000-8000-000000000012', 'Washi tape set', '✨', '{craft}', '{pink,lilac,blue,lemon,cream}', 8);

alter table public.sugarbyte_basket_catalog enable row level security;
revoke all on public.sugarbyte_basket_catalog from public, anon, authenticated;
grant select (id, name, emoji, themes, colors) on public.sugarbyte_basket_catalog to authenticated;
create policy sugarbyte_editors_read_basket_catalog on public.sugarbyte_basket_catalog
  for select to authenticated using (exists (
    select 1 from public.sugarbyte_memberships
    where user_id = (select auth.uid()) and role = 'editor'
  ));

create function public.sugarbyte_share_basket(
  target_list uuid, design_key uuid, basket_name text, theme_key text, palette text[], item_keys uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  basket_items jsonb;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'editor' then
    raise exception 'Editor access required' using errcode = '42501';
  end if;
  if design_key is null or coalesce(char_length(btrim(basket_name)), 0) not between 1 and 70
    or coalesce(theme_key, '') not in ('cozy', 'cafe', 'spa', 'craft')
    or coalesce(cardinality(palette), 0) not between 1 and 5
    or array_position(palette, null) is not null
    or not palette <@ array['pink','lilac','blue','lemon','cream']
    or coalesce(cardinality(item_keys), 0) not between 1 and 12
    or cardinality(item_keys) <> (select count(distinct key) from unnest(item_keys) as selected(key)) then
    raise exception 'Invalid basket' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object('name', c.name, 'emoji', c.emoji, 'source_key', c.id) order by picked.position)
    into basket_items
  from unnest(item_keys) with ordinality as picked(id, position)
  join public.sugarbyte_basket_catalog c using (id);
  if coalesce(jsonb_array_length(basket_items), 0) <> cardinality(item_keys) then
    raise exception 'Unknown basket item' using errcode = '22023';
  end if;

  insert into public.sugarbyte_designs (list_id, source_key, draft)
    values (target_list, design_key, jsonb_build_object('version', 1, 'pieces', jsonb_build_array(),
      'basket', jsonb_build_object('name', btrim(basket_name), 'theme', theme_key, 'colors', palette, 'items', basket_items)))
    on conflict (list_id, source_key) do nothing;
  if not found then return; end if;

  insert into public.sugarbyte_wishes (list_id, source_key, name, collection, emoji, price)
    select target_list, id, name, 'Brrr Basket Studio', emoji, estimate
    from public.sugarbyte_basket_catalog where id = any(item_keys) order by id
    on conflict (list_id, source_key) do nothing;
end;
$$;

revoke all on function public.sugarbyte_share_basket(uuid, uuid, text, text, text[], uuid[]) from public, anon, authenticated;
grant execute on function public.sugarbyte_share_basket(uuid, uuid, text, text, text[], uuid[]) to authenticated;

commit;
