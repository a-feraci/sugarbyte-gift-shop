begin;

alter table public.sugarbyte_designs add column updated_at timestamptz;

create function public.sugarbyte_design_contains_item(draft jsonb, item_key uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (draft -> 'pieces') @> jsonb_build_array(jsonb_build_object('source_key', item_key))
    or (draft -> 'basket' -> 'items') @> jsonb_build_array(jsonb_build_object('source_key', item_key));
$$;

revoke all on function public.sugarbyte_design_contains_item(jsonb, uuid) from public, anon, authenticated;

create function public.sugarbyte_restore_studio_wishes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.draft ? 'bag' or (new.draft -> 'basket') ? 'theme' then
    perform id from public.sugarbyte_lists where id = new.list_id for no key update;
    update public.sugarbyte_wishes w set archived = false
    where w.list_id = new.list_id and w.archived
      and w.collection in ('Ita Bag Studio', 'Brrr Basket Studio')
      and public.sugarbyte_design_contains_item(new.draft, w.source_key);
  end if;
  return new;
end;
$$;

revoke all on function public.sugarbyte_restore_studio_wishes() from public, anon, authenticated;
create trigger sugarbyte_restore_studio_wishes after insert on public.sugarbyte_designs
  for each row execute function public.sugarbyte_restore_studio_wishes();

create function public.sugarbyte_update_studio_design(
  target_list uuid, design_id uuid, expected_revision timestamptz, studio text, changes jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  original public.sugarbyte_designs%rowtype;
  fresh_key uuid := gen_random_uuid();
  next_draft jsonb;
  next_revision timestamptz := clock_timestamp();
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'editor' then
    raise exception 'Editor access required' using errcode = '42501';
  end if;
  perform id from public.sugarbyte_lists where id = target_list for no key update;
  select d.* into original from public.sugarbyte_designs d
    where d.id = design_id and d.list_id = target_list and d.submitted_by = auth.uid()
    for update;
  if not found then
    raise exception 'Only the design author can update this design' using errcode = '42501';
  end if;
  if original.updated_at is distinct from expected_revision then
    raise exception 'The design has already changed' using errcode = '40001';
  end if;
  if jsonb_typeof(changes) is distinct from 'object' or octet_length(changes::text) > 15000 then
    raise exception 'Invalid studio changes' using errcode = '22023';
  end if;

  if studio = 'ita' and jsonb_typeof(original.draft -> 'bag' -> 'name') = 'string' then
    perform public.sugarbyte_share_ita_bag(target_list, fresh_key, changes ->> 'bag_name',
      changes -> 'placements', coalesce(changes -> 'copy_counts', '{}'::jsonb));
  elsif studio = 'studio' and jsonb_typeof(original.draft -> 'basket' -> 'theme') = 'string' then
    perform public.sugarbyte_share_basket(target_list, fresh_key, changes ->> 'basket_name', changes ->> 'theme_key',
      array(select jsonb_array_elements_text(changes -> 'palette')),
      array(select jsonb_array_elements_text(changes -> 'item_keys')::uuid));
  else
    raise exception 'The design does not belong to this studio' using errcode = '22023';
  end if;

  delete from public.sugarbyte_designs d where d.list_id = target_list and d.source_key = fresh_key
    returning d.draft into strict next_draft;
  update public.sugarbyte_designs d set draft = next_draft, updated_at = next_revision where d.id = design_id;
  update public.sugarbyte_wishes w set archived = true
    where w.list_id = target_list and not w.archived and w.collection in ('Ita Bag Studio', 'Brrr Basket Studio')
      and public.sugarbyte_design_contains_item(original.draft, w.source_key)
      and not exists (select 1 from public.sugarbyte_designs d where d.list_id = target_list
        and public.sugarbyte_design_contains_item(d.draft, w.source_key));
  return next_revision;
end;
$$;

revoke all on function public.sugarbyte_update_studio_design(uuid, uuid, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.sugarbyte_update_studio_design(uuid, uuid, timestamptz, text, jsonb) to authenticated;

commit;
