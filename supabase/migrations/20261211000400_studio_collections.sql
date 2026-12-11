begin;

alter table public.sugarbyte_basket_catalog add column product_url text;

insert into public.sugarbyte_basket_catalog
  (id, name, emoji, themes, colors, estimate, product_url)
values
  ('bcab0000-0000-4000-8000-000000000101','Flower Knows Snow Ballet Charm · Pink Snow','❄️','{peppermint,snowballet}','{pink}',15,'https://flowerknows.co/products/snow-ballet-luminous-highlighter-charm?variant=64517632459121'),
  ('bcab0000-0000-4000-8000-000000000102','Flower Knows Snow Ballet Charm · White Snow','❄️','{snowballet}','{blue,cream}',15,'https://flowerknows.co/products/snow-ballet-luminous-highlighter-charm?variant=64517632426353'),
  ('bcab0000-0000-4000-8000-000000000103','Tree Hut Candy Cane Mini Sugar Scrub','🍬','{peppermint}','{pink,cream}',5,'https://www.treehutshea.com/products/candy-cane-mini-shea-sugar-scrub-3-4-oz'),
  ('bcab0000-0000-4000-8000-000000000104','Bath & Body Works Twisted Peppermint Mist','🫧','{peppermint}','{pink,cream}',17.95,'https://www.bathandbodyworks.com/es-us/p/twisted-peppermint-fine-fragrance-mist-028032874'),
  ('bcab0000-0000-4000-8000-000000000105','Bath & Body Works Twisted Peppermint Lotion','🧴','{peppermint}','{pink,cream}',15.95,'https://www.bathandbodyworks.com/p/twisted-peppermint-body-lotion-028032862'),
  ('bcab0000-0000-4000-8000-000000000106','Bath & Body Works Twisted Peppermint Single-Wick Candle','🕯️','{peppermint,snowballet}','{pink,blue,cream}',16.95,'https://www.bathandbodyworks.com/p/twisted-peppermint-single-wick-candle-028035602'),
  ('bcab0000-0000-4000-8000-000000000107','PINK Pink Lollipop Plaid Flannel Pajamas · check XXS','🎀','{peppermint}','{pink}',69.95,'https://www.victoriassecret.com/us/pink/sleepwear-catalog/5000011164?brand=pink&choice=7V8I'),
  ('bcab0000-0000-4000-8000-000000000108','PINK Cream Presents & Dogs Flannel Pajamas · check XXS','🎁','{gingerbread}','{cream}',69.95,'https://www.victoriassecret.com/us/pink/sleepwear-catalog/5000011164?brand=pink'),
  ('bcab0000-0000-4000-8000-000000000109','PINK Marshmallow Spritz Me! Hair & Body Mist','🍡','{peppermint,gingerbread}','{pink,cream}',19.95,'https://www.victoriassecret.com/us/pink/beauty/select-styles?brand=beauty'),
  ('bcab0000-0000-4000-8000-000000000110','Douglas Gingerbread Girl plush','🍪','{gingerbread}','{cream,pink}',13.95,'https://douglascuddletoy.com/product-category/seasonal/winter-holidays/page/3/'),
  ('bcab0000-0000-4000-8000-000000000111','Douglas Mini Mistie Soft Arctic Fox plush','🦊','{snowballet}','{blue,cream}',15.95,'https://douglascuddletoy.com/shop/trend/softs/mini-mistie-soft-arctic-fox/'),
  ('bcab0000-0000-4000-8000-000000000112','Douglas Cozy Christmas Sassy Sak with Reindeer','🦌','{gingerbread}','{cream}',23.95,'https://douglascuddletoy.com/product-category/seasonal/winter-holidays/page/3/'),
  ('bcab0000-0000-4000-8000-000000000113','Jellycat Gingerbread Fred plush and storybook','🧸','{gingerbread}','{cream}',52,'https://us.jellycat.com/gingerbread-fred-book-and-jolly-gingerbread-fred-original/'),
  ('bcab0000-0000-4000-8000-000000000114','Threshold Cream Oversized Primalush Throw','☁️','{peppermint,snowballet,gingerbread}','{cream}',15,'https://www.target.com/p/-/A-54568237'),
  ('bcab0000-0000-4000-8000-000000000115','Barefoot Dreams CozyChic Ribbed Throw','☁️','{gingerbread,snowballet}','{cream}',160,'https://www.barefootdreams.com/products/copy-of-cozychic%C2%AE-ribbed-throw'),
  ('bcab0000-0000-4000-8000-000000000116','Tree Hut Candy Cane Lip Butter','💄','{peppermint}','{pink,cream}',6.99,'https://www.target.com/s/tree%2Bhut%2Bcandy%2Bcane%2Blip%2Bgloss'),
  ('bcab0000-0000-4000-8000-000000000117','Glossier Hot Cocoa Balm Dotcom','🍫','{gingerbread}','{cream}',16,'https://www.glossier.com/products/balm-dotcom?variant=45782322184437'),
  ('bcab0000-0000-4000-8000-000000000118','Laneige Minty Lip Duo · check restock','💄','{peppermint,snowballet}','{pink,blue}',24,'https://www.sephora.com/product/laneige-minty-lip-duo-P518095'),
  ('bcab0000-0000-4000-8000-000000000119','Starbucks Bearista Bow Tumbler','🎀','{peppermint,gingerbread}','{pink,cream}',29.95,'https://about.starbucks.com/stories/2026/discover-starbucks-2026-holiday-merchandise-in-coffeehouses-starting-nov-5/'),
  ('bcab0000-0000-4000-8000-000000000120','Starbucks Pink Owala Shimmer Bottle','🧋','{peppermint,snowballet}','{pink}',32.95,'https://about.starbucks.com/stories/2026/discover-starbucks-2026-holiday-merchandise-in-coffeehouses-starting-nov-5/'),
  ('bcab0000-0000-4000-8000-000000000121','Starbucks Holiday Village Ceramic Mug','☕','{gingerbread}','{cream}',24.95,'https://about.starbucks.com/stories/2026/discover-starbucks-2026-holiday-merchandise-in-coffeehouses-starting-nov-5/'),
  ('bcab0000-0000-4000-8000-000000000122','Stanley Quencher Luxe 30 oz · Starlight Shimmer','🥤','{snowballet}','{blue,cream}',45,'https://www.stanley1913.com/products/cyber-monday-quencher-luxe-h2-0-flowstate-tumbler-30-oz?variant=53973583823208');

create or replace function public.sugarbyte_share_basket(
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
    or coalesce(theme_key, '') not in ('cozy', 'cafe', 'spa', 'craft', 'peppermint', 'snowballet', 'gingerbread')
    or coalesce(cardinality(palette), 0) not between 1 and 5 or array_position(palette, null) is not null
    or not palette <@ array['pink','lilac','blue','lemon','cream']
    or coalesce(cardinality(item_keys), 0) not between 1 and 24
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

  insert into public.sugarbyte_wishes (list_id, source_key, name, collection, emoji, price, product_url)
    select target_list, id, name, 'Brrr Basket Studio', emoji, estimate, product_url
    from public.sugarbyte_basket_catalog where id = any(item_keys) order by id
    on conflict (list_id, source_key) do nothing;
end;
$$;

create or replace function public.sugarbyte_share_ita_bag(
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
    {"charm":"club","name":"Literature Club book pin","id":"17ab0000-0000-4000-8000-000000000022","price":8}
  ]';
  pieces jsonb;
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

commit;
