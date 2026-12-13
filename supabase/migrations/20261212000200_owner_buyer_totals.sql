begin;

create or replace function public.sugarbyte_owner_dashboard(target_list uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  family jsonb;
  gifts jsonb;
begin
  if public.sugarbyte_my_role(target_list) is distinct from 'owner' then
    raise exception 'Owner access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'buyer_id', member.user_id, 'name', member.display_name, 'email', account.email,
    'signed_in', account.last_sign_in_at is not null
  ) order by coalesce(member.display_name, account.email)), '[]'::jsonb)
  into family
  from public.sugarbyte_memberships member
  join auth.users account on account.id = member.user_id
  where member.list_id = target_list and member.role = 'buyer';

  select coalesce(jsonb_agg(jsonb_build_object(
    'wish', wish.name, 'status', claim.status, 'quantity', wish.quantity, 'price', wish.price,
    'buyer_id', claim.buyer_id,
    'buyer', coalesce(member.display_name, account.email, 'Former buyer'),
    'received', received.wish_id is not null, 'archived', wish.archived
  ) order by wish.name), '[]'::jsonb)
  into gifts
  from public.sugarbyte_claims claim
  join public.sugarbyte_wishes wish on (wish.list_id, wish.id) = (claim.list_id, claim.wish_id)
  left join public.sugarbyte_memberships member
    on member.list_id = claim.list_id and member.user_id = claim.buyer_id
  left join auth.users account on account.id = member.user_id
  left join public.sugarbyte_received_wishes(target_list) received on received.wish_id = wish.id
  where claim.list_id = target_list;

  return jsonb_build_object('family', family, 'gifts', gifts);
end;
$$;

commit;
