begin;

insert into public.sugarbyte_lists (id, title)
values ('2a255a90-63bb-49ee-97fb-87e0dab90101', 'Sugarbyte sample wishlist')
on conflict (id) do nothing;

insert into public.sugarbyte_wishes
  (id, list_id, source_key, name, collection, price, emoji, color, heart_rank)
values
  ('5dc99908-6285-4dd7-bb3a-6f470e0a6101', '2a255a90-63bb-49ee-97fb-87e0dab90101',
    'cb9a10c0-3c83-452e-a550-8d782df82101', 'Ribbon arcade charm', 'Pin board', 8.50, '🎀', 'pink', 4),
  ('5dc99908-6285-4dd7-bb3a-6f470e0a6102', '2a255a90-63bb-49ee-97fb-87e0dab90101',
    'cb9a10c0-3c83-452e-a550-8d782df82102', 'Lemon star plush', 'Brrr Basket', 15.00, '⭐', 'lemon', 2),
  ('5dc99908-6285-4dd7-bb3a-6f470e0a6103', '2a255a90-63bb-49ee-97fb-87e0dab90101',
    'cb9a10c0-3c83-452e-a550-8d782df82103', 'Lilac cupcake pin', 'Pin board', 6.00, '🧁', 'lilac', 0)
on conflict (id) do nothing;

insert into public.sugarbyte_designs (id, list_id, source_key, draft)
values (
  'f2fc77d2-ebc6-4a7c-9a97-7e523afbb101',
  '2a255a90-63bb-49ee-97fb-87e0dab90101',
  'ab0b6790-8735-4a6c-8d2b-3e5331e62101',
  '{
    "version": 1,
    "pieces": [
      {"side":"front","charm":"bow","x":45,"y":35},
      {"side":"front","charm":"cupcake","x":72,"y":66},
      {"side":"back","charm":"star","x":35,"y":35},
      {"side":"back","charm":"pearls","x":64,"y":64}
    ],
    "basket": {
      "name":"Lemon Star Sample Basket",
      "items":[{"name":"Lemon star plush","category":"Brrr Basket","rank":2}]
    }
  }'::jsonb
)
on conflict (id) do nothing;

commit;
