begin;

create table public.sugarbyte_lists (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100)
);

create table public.sugarbyte_memberships (
  list_id uuid not null references public.sugarbyte_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'buyer')),
  primary key (list_id, user_id)
);

create index sugarbyte_memberships_user_idx on public.sugarbyte_memberships(user_id);

create table public.sugarbyte_wishes (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.sugarbyte_lists(id) on delete cascade,
  source_key uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  collection text not null check (char_length(btrim(collection)) between 1 and 100),
  price numeric(10, 2) check (price between 0 and 99999999.99),
  product_url text check (char_length(product_url) <= 2048 and product_url ~* '^https?://[^[:space:]]+$'),
  emoji text check (char_length(emoji) <= 20),
  color text check (color in ('pink', 'lilac', 'blue', 'lemon', 'cream')),
  heart_rank smallint not null default 0 check (heart_rank between 0 and 4),
  photo_path text check (
    split_part(photo_path, '/', 1) = list_id::text
    and photo_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
  ),
  archived boolean not null default false,
  unique (list_id, source_key),
  unique (list_id, id)
);

create table public.sugarbyte_designs (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.sugarbyte_lists(id) on delete cascade,
  source_key uuid not null,
  submitted_by uuid default auth.uid() references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  draft jsonb not null check (
    octet_length(draft::text) <= 262144
    and jsonb_typeof(draft) = 'object'
    and draft @> '{"version":1}'
    and coalesce(jsonb_typeof(draft -> 'pieces') = 'array', false)
    and coalesce(jsonb_typeof(draft -> 'basket' -> 'name') = 'string', false)
    and coalesce(jsonb_typeof(draft -> 'basket' -> 'items') = 'array', false)
  ),
  unique (list_id, source_key)
);

create index sugarbyte_designs_list_idx on public.sugarbyte_designs(list_id, submitted_at desc);

create table public.sugarbyte_claims (
  list_id uuid not null,
  wish_id uuid primary key,
  buyer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  status text not null default 'claimed' check (status in ('claimed', 'purchased')),
  foreign key (list_id, wish_id) references public.sugarbyte_wishes(list_id, id) on delete cascade
);

create index sugarbyte_claims_list_idx on public.sugarbyte_claims(list_id);

alter table public.sugarbyte_lists enable row level security;
alter table public.sugarbyte_memberships enable row level security;
alter table public.sugarbyte_wishes enable row level security;
alter table public.sugarbyte_designs enable row level security;
alter table public.sugarbyte_claims enable row level security;

revoke all on public.sugarbyte_lists, public.sugarbyte_memberships, public.sugarbyte_wishes,
  public.sugarbyte_designs, public.sugarbyte_claims from public, anon, authenticated;
grant select on public.sugarbyte_lists, public.sugarbyte_memberships, public.sugarbyte_wishes,
  public.sugarbyte_designs, public.sugarbyte_claims to authenticated;
grant insert (list_id, source_key, name, collection, price, product_url, emoji, color, heart_rank, photo_path)
  on public.sugarbyte_wishes to authenticated;
grant update (name, collection, price, product_url, emoji, color, heart_rank, photo_path, archived)
  on public.sugarbyte_wishes to authenticated;
grant insert (list_id, source_key, draft) on public.sugarbyte_designs to authenticated;
grant insert (list_id, wish_id), update (status), delete on public.sugarbyte_claims to authenticated;

create policy sugarbyte_read_own_membership on public.sugarbyte_memberships
  for select to authenticated using (user_id = (select auth.uid()));

create function public.sugarbyte_my_role(target_list uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select membership.role
  from public.sugarbyte_memberships as membership
  where membership.list_id = target_list and membership.user_id = (select auth.uid());
$$;

revoke all on function public.sugarbyte_my_role(uuid) from public, anon, authenticated;
grant execute on function public.sugarbyte_my_role(uuid) to authenticated;

create policy sugarbyte_read_member_lists on public.sugarbyte_lists
  for select to authenticated using (public.sugarbyte_my_role(id) is not null);

create policy sugarbyte_read_member_wishes on public.sugarbyte_wishes
  for select to authenticated using (public.sugarbyte_my_role(list_id) is not null);

create policy sugarbyte_publish_editor_wishes on public.sugarbyte_wishes
  for insert to authenticated with check (public.sugarbyte_my_role(list_id) = 'editor');

create policy sugarbyte_update_editor_wishes on public.sugarbyte_wishes
  for update to authenticated using (public.sugarbyte_my_role(list_id) = 'editor')
  with check (public.sugarbyte_my_role(list_id) = 'editor');

create policy sugarbyte_read_member_designs on public.sugarbyte_designs
  for select to authenticated using (public.sugarbyte_my_role(list_id) is not null);

create policy sugarbyte_submit_editor_designs on public.sugarbyte_designs
  for insert to authenticated with check (
    public.sugarbyte_my_role(list_id) = 'editor' and submitted_by = (select auth.uid())
  );

create policy sugarbyte_read_adult_claims on public.sugarbyte_claims
  for select to authenticated using (public.sugarbyte_my_role(list_id) in ('owner', 'buyer'));

create policy sugarbyte_reserve_own_gift on public.sugarbyte_claims
  for insert to authenticated with check (
    public.sugarbyte_my_role(list_id) in ('owner', 'buyer')
    and buyer_id = (select auth.uid())
    and status = 'claimed'
    and exists (
      select 1 from public.sugarbyte_wishes as wish
      where wish.id = sugarbyte_claims.wish_id and wish.list_id = sugarbyte_claims.list_id and not wish.archived
    )
  );

create policy sugarbyte_update_own_claim on public.sugarbyte_claims
  for update to authenticated using (
    public.sugarbyte_my_role(list_id) in ('owner', 'buyer') and buyer_id = (select auth.uid())
  ) with check (
    public.sugarbyte_my_role(list_id) in ('owner', 'buyer') and buyer_id = (select auth.uid())
  );

create policy sugarbyte_release_claim on public.sugarbyte_claims
  for delete to authenticated using (
    public.sugarbyte_my_role(list_id) = 'owner'
    or (public.sugarbyte_my_role(list_id) = 'buyer' and buyer_id = (select auth.uid()))
  );

create function public.sugarbyte_submit(target_list uuid, wishes jsonb, design_key uuid default null, design_draft jsonb default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  wish_count integer;
  design_id uuid;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'editor' then
    raise exception 'Editor access required' using errcode = '42501';
  end if;
  if jsonb_typeof(wishes) is distinct from 'array' then
    raise exception 'Wishes must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(wishes) > 200 or octet_length(wishes::text) > 1048576
    or (design_key is null) <> (design_draft is null) then
    raise exception 'Invalid submission size or missing design key or draft' using errcode = '22023';
  end if;

  insert into public.sugarbyte_wishes (list_id, source_key, name, collection, price, product_url, emoji, color, heart_rank, photo_path)
  select target_list, entry.source_key, entry.name, entry.collection, entry.price, nullif(entry.product_url, ''),
    nullif(entry.emoji, ''), nullif(entry.color, ''), coalesce(entry.heart_rank, 0), entry.photo_path
  from jsonb_to_recordset(wishes) as entry(
    source_key uuid, name text, collection text, price numeric, product_url text,
    emoji text, color text, heart_rank smallint, photo_path text
  )
  on conflict (list_id, source_key) do update set
    name = excluded.name, collection = excluded.collection, price = excluded.price,
    product_url = excluded.product_url, emoji = excluded.emoji, color = excluded.color,
    heart_rank = excluded.heart_rank, photo_path = excluded.photo_path, archived = false;
  get diagnostics wish_count = row_count;

  if design_key is not null then
    insert into public.sugarbyte_designs (list_id, source_key, draft)
    values (target_list, design_key, design_draft)
    on conflict (list_id, source_key) do nothing;

    select design.id into design_id
    from public.sugarbyte_designs as design
    where design.list_id = target_list and design.source_key = design_key;
  end if;
  return jsonb_build_object('wish_count', wish_count, 'design_id', design_id);
end;
$$;

revoke all on function public.sugarbyte_submit(uuid, jsonb, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.sugarbyte_submit(uuid, jsonb, uuid, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sugarbyte-wish-photos', 'sugarbyte-wish-photos', false, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']);

create policy sugarbyte_read_member_photos on storage.objects
  for select to authenticated using (
    bucket_id = 'sugarbyte-wish-photos'
    and exists (
      select 1 from public.sugarbyte_memberships as membership
      where membership.user_id = (select auth.uid())
        and membership.list_id::text = split_part(name, '/', 1)
    )
  );

create policy sugarbyte_upload_editor_photos on storage.objects
  for insert to authenticated with check (
    bucket_id = 'sugarbyte-wish-photos'
    and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
    and exists (
      select 1 from public.sugarbyte_memberships as membership
      where membership.user_id = (select auth.uid()) and membership.role = 'editor'
        and membership.list_id::text = split_part(name, '/', 1)
    )
  );

commit;
