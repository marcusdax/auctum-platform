-- GS1 Digital Link: products carry an optional retail barcode (GTIN-8/12/13/14). With it, the QR
-- codes shops print encode https://<site>/01/<GTIN-14>/10/<lot>, read by retail and GS1 apps as
-- GTIN + lot and by any phone as the lot's Auctum scan page.
begin;

-- GS1 mod-10 check digit (weights 3,1 from the right, excluding the check digit)
create or replace function public.gs1_valid(p text) returns boolean
language plpgsql immutable as $$
declare s text := regexp_replace(coalesce(p, ''), '[\s-]', '', 'g'); n int; sum int := 0; i int; d int;
begin
  if s !~ '^\d+$' then return false; end if;
  n := length(s);
  if n not in (8, 12, 13, 14) then return false; end if;
  for i in 1 .. n - 1 loop
    d := substr(s, n - i, 1)::int;
    sum := sum + case when i % 2 = 1 then d * 3 else d end;
  end loop;
  return (10 - sum % 10) % 10 = substr(s, n, 1)::int;
end $$;

alter table public.products add column if not exists gtin text;
alter table public.products drop constraint if exists products_gtin_check;
alter table public.products add constraint products_gtin_check check (gtin is null or public.gs1_valid(gtin));
-- one product per barcode per seller (a shop may list a roaster's bag under the roaster's GTIN)
create unique index if not exists products_gtin_per_seller on public.products (account_id, (lpad(gtin, 14, '0'))) where gtin is not null;

notify pgrst, 'reload schema';
commit;
