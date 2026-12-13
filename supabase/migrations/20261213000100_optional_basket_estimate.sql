begin;

-- Seasonal listings may have a valid product link before a price is available.
alter table public.sugarbyte_basket_catalog alter column estimate drop not null;

commit;
