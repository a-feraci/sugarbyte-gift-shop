begin;

create or replace function public.sugarbyte_share_ita_bag(
  target_list uuid, design_key uuid, bag_name text, placements jsonb, copy_counts jsonb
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
    {"charm":"headphones","name":"Pastel headphones pin","id":"17ab0000-0000-4000-8000-000000000010","price":10},
    {"charm":"sayori","name":"Sayori keychain","id":"17ab0000-0000-4000-8000-000000000011","price":12},
    {"charm":"monika","name":"Monika keychain","id":"17ab0000-0000-4000-8000-000000000012","price":12},
    {"charm":"natsuki","name":"Natsuki keychain","id":"17ab0000-0000-4000-8000-000000000013","price":12},
    {"charm":"yuri","name":"Yuri keychain","id":"17ab0000-0000-4000-8000-000000000014","price":12},
    {"charm":"luka","name":"Megurine Luka keychain","id":"17ab0000-0000-4000-8000-000000000015","price":13},
    {"charm":"madoka","name":"Madoka keychain","id":"17ab0000-0000-4000-8000-000000000016","price":13},
    {"charm":"kangel","name":"KAngel keychain","id":"17ab0000-0000-4000-8000-000000000017","price":13},
    {"charm":"misa","name":"Misa keychain","id":"17ab0000-0000-4000-8000-000000000018","price":13},
    {"charm":"ochaco","name":"Ochaco keychain","id":"17ab0000-0000-4000-8000-000000000019","price":13},
    {"charm":"sylveon","name":"Sylveon keychain","id":"17ab0000-0000-4000-8000-000000000020","price":12},
    {"charm":"jirachi","name":"Jirachi star charm","id":"17ab0000-0000-4000-8000-000000000021","price":11},
    {"charm":"club","name":"Literature Club book pin","id":"17ab0000-0000-4000-8000-000000000022","price":8},
    {"charm":"ironmouse","name":"Ironmouse Rounded Acrylic Keychain","id":"3c7eb089-5fd5-ad0b-c3e9-06215f39daf5","price":13,"url":"https://www.etsy.com/listing/1321715128","image":"https://i.etsystatic.com/17501194/r/il/b4becb/8177974785/il_1080xN.8177974785_l7i4.jpg"},
    {"charm":"ironmouse_cutiebunni","name":"Ironmouse Enamel Pin · Cutie Bunni","id":"3a2c20f9-f81c-c84d-3482-f834ef613f6d","price":12,"url":"https://cutie-bunni.myshopify.com/products/ironmouse-enamel-pin","image":"https://cdn.shopify.com/s/files/1/0249/3798/8193/files/rn-image_picker_lib_temp_5e74d9e9-5952-44cf-b1d7-7bf968ab4eae.jpg?v=1711421303"},
    {"charm":"ironmouse_ironmart","name":"Ironmouse IronMart Enamel Pin Set","id":"a5b4eed1-db2a-8227-a595-14488894e30a","price":24.99,"url":"https://ironmouse.com/products/ironmart-enamel-pin-set","image":"https://cdn.shopify.com/s/files/1/0960/6378/3196/files/Pin_set_1.png?v=1793716368"},
    {"charm":"chocola","name":"Chocola Rounded Acrylic Keychain","id":"89975bbe-7a7d-9bd1-e86e-ec2b6fe18e64","price":13,"url":"https://www.etsy.com/listing/1087141582","image":"https://i.etsystatic.com/17501194/r/il/bf42da/8178041181/il_1080xN.8178041181_hq4c.jpg"},
    {"charm":"taiga","name":"Aisaka Taiga Rounded Acrylic Keychain","id":"1b5e063a-2df0-2247-ac6b-b499182ccd94","price":13,"url":"https://www.etsy.com/listing/681548390","image":"https://i.etsystatic.com/17501194/r/il/c1a4a9/7778198027/il_1080xN.7778198027_3x8l.jpg"}
  ]';
  pieces jsonb;
  quantities jsonb;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'editor' then
    raise exception 'Editor access required' using errcode = '42501';
  end if;
  if design_key is null or coalesce(char_length(btrim(bag_name)), 0) not between 1 and 70
    or jsonb_typeof(placements) is distinct from 'array' or octet_length(placements::text) > 12000 then
    raise exception 'Invalid bag' using errcode = '22023';
  end if;
  if jsonb_array_length(placements) not between 1 and 36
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
  ) order by p.side, p.y, p.x, p.charm) into pieces
  from jsonb_to_recordset(placements) as p(charm text, side text, x numeric, y numeric)
  join jsonb_to_recordset(catalog) as c(charm text, name text, id uuid) using (charm);
  if coalesce(jsonb_array_length(pieces), 0) <> jsonb_array_length(placements)
    or (select count(distinct (side, x, y)) from jsonb_to_recordset(pieces) as p(side text, x numeric, y numeric))
      <> jsonb_array_length(pieces) then
    raise exception 'Unknown charm or overlapping placement' using errcode = '22023';
  end if;

  if jsonb_typeof(copy_counts) is distinct from 'object' or octet_length(copy_counts::text) > 1800 then
    raise exception 'Invalid quantities' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each(copy_counts) as requested(charm, quantity)
    where jsonb_typeof(requested.quantity) <> 'number'
      or requested.quantity::text !~ '^([1-9]|[12][0-9]|3[0-6])$'
      or not exists (select 1 from jsonb_to_recordset(pieces) as p(charm text) where p.charm = requested.charm)
  ) then
    raise exception 'Invalid charm quantity' using errcode = '22023';
  end if;
  select jsonb_object_agg(p.charm, coalesce((copy_counts ->> p.charm)::integer, p.placements))
    into quantities
    from (select charm, count(*)::integer as placements
      from jsonb_to_recordset(pieces) as item(charm text) group by charm) p;

  insert into public.sugarbyte_designs (list_id, source_key, draft)
    values (target_list, design_key, jsonb_build_object('version', 1, 'pieces', pieces,
      'bag', jsonb_build_object('name', btrim(bag_name), 'quantities', quantities), 'basket', '{"name":"","items":[]}'::jsonb))
    on conflict (list_id, source_key) do nothing;
  if not found then return; end if;

  insert into public.sugarbyte_wishes (list_id, source_key, name, collection, price, quantity, product_url, product_image_url)
    select target_list, c.id, c.name, 'Ita Bag Studio', c.price, (quantities ->> c.charm)::integer, c.url, c.image
    from jsonb_to_recordset(catalog) as c(id uuid, charm text, name text, price numeric, url text, image text)
    where exists (select 1 from jsonb_to_recordset(pieces) as p(source_key uuid) where p.source_key = c.id)
    order by c.id
    on conflict (list_id, source_key) do update set quantity = case
      when excluded.source_key in ('89975bbe-7a7d-9bd1-e86e-ec2b6fe18e64', '1b5e063a-2df0-2247-ac6b-b499182ccd94')
        and sugarbyte_wishes.collection <> 'Ita Bag Studio' then sugarbyte_wishes.quantity
      else excluded.quantity
    end;
end;
$$;

commit;
