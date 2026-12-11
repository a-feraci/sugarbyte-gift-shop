begin;

create function public.sugarbyte_share_ita_bag(
  target_list uuid, design_key uuid, bag_name text, placements jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  catalog constant jsonb := '[
    {"charm":"bow","name":"Gingham bow charm","id":"17ab0000-0000-4000-8000-000000000001","price":8},
    {"charm":"cupcake","name":"Frosted cupcake pin","id":"17ab0000-0000-4000-8000-000000000002","price":9},
    {"charm":"heart","name":"Pixel heart pin","id":"17ab0000-0000-4000-8000-000000000003","price":7},
    {"charm":"star","name":"Star dangle charm","id":"17ab0000-0000-4000-8000-000000000004","price":9},
    {"charm":"pearls","name":"Pearl strand","id":"17ab0000-0000-4000-8000-000000000005","price":10},
    {"charm":"letter","name":"Love letter pin","id":"17ab0000-0000-4000-8000-000000000006","price":7},
    {"charm":"wand","name":"Star wand charm","id":"17ab0000-0000-4000-8000-000000000007","price":12},
    {"charm":"moon","name":"Crescent moon charm","id":"17ab0000-0000-4000-8000-000000000008","price":9},
    {"charm":"flower","name":"Pastel flower charm","id":"17ab0000-0000-4000-8000-000000000009","price":8},
    {"charm":"headphones","name":"Pastel headphones pin","id":"17ab0000-0000-4000-8000-000000000010","price":10}
  ]';
  pieces jsonb;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'editor' then
    raise exception 'Editor access required' using errcode = '42501';
  end if;
  if design_key is null or coalesce(char_length(btrim(bag_name)), 0) not between 1 and 70
    or jsonb_typeof(placements) is distinct from 'array' or octet_length(placements::text) > 5000 then
    raise exception 'Invalid bag' using errcode = '22023';
  end if;
  if jsonb_array_length(placements) not between 1 and 10
    or exists (
      select 1 from jsonb_to_recordset(placements) as p(charm text, side text, x numeric, y numeric)
      where p.charm is null or p.side is null or p.side not in ('front','back')
        or p.x is null or p.y is null or p.x not between 8 and 92 or p.y not between 10 and 90
        or (p.side = 'front' and (p.x < 26 or p.x > 74) and (p.y < 32 or p.y > 68))
    ) then
    raise exception 'Invalid charm placement' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object(
    'charm', p.charm, 'side', p.side, 'x', p.x, 'y', p.y, 'source_key', c.id, 'name', c.name
  ) order by p.charm) into pieces
  from jsonb_to_recordset(placements) as p(charm text, side text, x numeric, y numeric)
  join jsonb_to_recordset(catalog) as c(charm text, name text, id uuid) using (charm);
  if coalesce(jsonb_array_length(pieces), 0) <> jsonb_array_length(placements)
    or (select count(distinct charm) from jsonb_to_recordset(pieces) as p(charm text)) <> jsonb_array_length(pieces) then
    raise exception 'Unknown or repeated charm' using errcode = '22023';
  end if;

  insert into public.sugarbyte_designs (list_id, source_key, draft)
    values (target_list, design_key, jsonb_build_object('version', 1, 'pieces', pieces,
      'bag', jsonb_build_object('name', btrim(bag_name)), 'basket', '{"name":"","items":[]}'::jsonb))
    on conflict (list_id, source_key) do nothing;
  if not found then return; end if;

  insert into public.sugarbyte_wishes (list_id, source_key, name, collection, price)
    select target_list, c.id, c.name, 'Ita Bag Studio', c.price
    from jsonb_to_recordset(catalog) as c(id uuid, name text, price numeric)
    where exists (select 1 from jsonb_to_recordset(pieces) as p(source_key uuid) where p.source_key = c.id)
    order by c.id
    on conflict (list_id, source_key) do nothing;
end;
$$;

revoke all on function public.sugarbyte_share_ita_bag(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.sugarbyte_share_ita_bag(uuid, uuid, text, jsonb) to authenticated;

commit;
