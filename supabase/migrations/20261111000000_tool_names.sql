-- One name per tool: the database registry now matches the app's tool registry
-- (src/components/primitives/data.ts), so cards, drawers, plans and the Copartner agree.
begin;
update public.tools set name = 'Income Guarantee Tracker' where slug = 'income-guarantee-tracker';
update public.tools set name = 'Learn Catalog' where slug = 'learn-catalog';
update public.tools set name = 'Lot Verify' where slug = 'lot-verify';
update public.tools set name = 'Compliance & License' where slug = 'compliance-license';
update public.tools set name = 'Selected Lots' where slug = 'curated-lots';
commit;
notify pgrst, 'reload schema';
