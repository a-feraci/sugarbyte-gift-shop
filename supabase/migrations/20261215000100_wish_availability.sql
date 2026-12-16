begin;

alter table public.sugarbyte_wishes
  add column product_availability text check (product_availability in ('sold_out', 'preorder')),
  add column product_arrival text check (
    product_arrival is null or (char_length(btrim(product_arrival)) between 1 and 80 and product_availability is not distinct from 'preorder')
  );

-- Storefront status describes the linked product and should clear when that link is replaced.
create function public.sugarbyte_clear_old_wish_availability()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.product_url is distinct from old.product_url then
    if new.product_availability is not distinct from old.product_availability then
      new.product_availability := null;
      new.product_arrival := null;
    elsif new.product_arrival is not distinct from old.product_arrival then
      new.product_arrival := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger sugarbyte_clear_old_wish_availability before update of product_url on public.sugarbyte_wishes
  for each row execute function public.sugarbyte_clear_old_wish_availability();

commit;
