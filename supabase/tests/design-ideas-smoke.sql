begin;

do $test$
declare
  family_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  outsider_id uuid := gen_random_uuid();
  idea_id uuid := gen_random_uuid();
begin
  insert into auth.users (id) values (buyer_id), (editor_id), (outsider_id);
  insert into public.sugarbyte_lists (id, title)
    values (family_id, 'Test family'), (other_id, 'Other test list');
  insert into public.sugarbyte_memberships (list_id, user_id, role)
    values (family_id, buyer_id, 'buyer'), (family_id, editor_id, 'editor');
  if has_column_privilege('anon', 'public.sugarbyte_design_ideas', 'title', 'select')
    or has_column_privilege('authenticated', 'public.sugarbyte_design_ideas', 'submitted_by', 'select') then
    raise exception 'Anonymous access or author ID exposed';
  end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', buyer_id::text, true);
  insert into public.sugarbyte_design_ideas (id, list_id, kind, title, theme, items)
    values (idea_id, family_id, 'basket', 'Cocoa basket', 'Pink and cream', 'Cocoa and a bow')
    on conflict (id) do nothing;
  insert into public.sugarbyte_design_ideas (id, list_id, kind, title, theme, items)
    values (idea_id, family_id, 'basket', 'Cocoa basket', 'Pink and cream', 'Cocoa and a bow')
    on conflict (id) do nothing;
  if (select count(id) from public.sugarbyte_design_ideas where list_id = family_id) <> 1 then
    raise exception 'Buyer could not save an idea once';
  end if;
  begin
    insert into public.sugarbyte_design_ideas (id, list_id, kind, title, theme, items)
      values (gen_random_uuid(), other_id, 'bag', 'Bag', '', 'Bow');
    raise exception 'Buyer could share an idea to an uninvited list';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  if (select title from public.sugarbyte_design_ideas where id = idea_id) is distinct from 'Cocoa basket' then
    raise exception 'Editor could not see the shared idea';
  end if;
  begin
    insert into public.sugarbyte_design_ideas (id, list_id, kind, title, theme, items)
      values (gen_random_uuid(), family_id, 'bag', 'Bag', '', 'Bow');
    raise exception 'Editor could use the buyer idea submission';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', outsider_id::text, true);
  if exists (select id from public.sugarbyte_design_ideas where id = idea_id) then
    raise exception 'Uninvited account can see a shared idea';
  end if;
end;
$test$;

rollback;

select 'PASS: buyers can share with list members, retries are safe, and other lists stay private' as result;
