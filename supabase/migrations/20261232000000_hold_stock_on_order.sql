-- Medusa "partly built" item: hold stock when a draft order is placed, not only on confirm.
-- Until now place_order() (the buyer-facing checkout — "draft order" in Medusa's own terms) never
-- touched stock_qty at all; only advance_sales_order()'s move to 'confirmed' did. Two buyers could
-- both place the last unit, and whichever seller confirmed first silently sold stock the other
-- buyer already believed they had. place_order now takes stock at creation time (same oversell
-- guard advance_sales_order already used), so the second buyer is refused immediately instead of
-- the seller discovering it later. advance_sales_order's own stock-taking step is a no-op once
-- stock_taken is already true, so nothing double-decrements, and its existing cancel/return logic
-- already applies regardless of which stage took the stock.
begin;

create or replace function public.place_order(p_lines jsonb, p_ship_to text default '', p_notes text default '', p_channel text default 'market') returns jsonb
language plpgsql security definer set search_path = public as $$
declare pr record; o sales_orders; v_name text; v_email text; v_contact uuid; s record; l jsonb; v_took boolean := false;
begin
  if auth.uid() is null then raise exception 'sign in to place an order' using errcode = '42501'; end if;
  select * into pr from public.price_lines(p_lines);
  if exists (select 1 from jsonb_array_elements(pr.o_lines) x where not (x ->> 'published')::boolean) then raise exception 'that product is not on sale right now'; end if;
  if pr.o_seller = auth.uid() then raise exception 'you cannot order your own products'; end if;
  if p_channel not in ('market', 'feed', 'storefront') then raise exception 'unknown channel'; end if;

  -- hold stock now, not at confirm — a line with no tracked stock_qty (null) is never limited
  for l in select * from jsonb_array_elements(pr.o_lines) where value ? 'product_id' loop
    update products set stock_qty = stock_qty - (l ->> 'qty')::numeric
     where id = (l ->> 'product_id')::uuid and stock_qty is not null;
    if found then v_took := true; end if;
    if exists (select 1 from products where id = (l ->> 'product_id')::uuid and stock_qty < 0) then
      raise exception 'not enough % in stock right now', l ->> 'name';
    end if;
  end loop;

  select coalesce(nullif(a.business_name, ''), a.display_name), u.email into v_name, v_email from accounts a join auth.users u on u.id = a.user_id where a.user_id = auth.uid();
  v_contact := public.crm_contact_for(pr.o_seller, auth.uid(), v_name, v_email, null, 'customer');
  insert into sales_orders (seller_account_id, buyer_account_id, customer_id, order_no, channel, lines, subtotal, total, currency, buyer_name, buyer_email, ship_to, notes, history, seller_name, stock_taken)
  values (pr.o_seller, auth.uid(), v_contact, public.next_order_no(pr.o_seller), p_channel, pr.o_lines, pr.o_total, pr.o_total, pr.o_currency, coalesce(v_name, ''), v_email,
          left(coalesce(p_ship_to, ''), 500), left(coalesce(p_notes, ''), 2000), jsonb_build_array(jsonb_build_object('status', 'requested', 'at', now(), 'by', 'buyer')), public.sender_name(pr.o_seller), v_took)
  returning * into o;
  perform public.crm_note(o.seller_account_id, v_contact, 'Order #' || o.order_no || ' placed — ' || o.total || ' ' || o.currency || ' (' || p_channel || ')');
  perform public.notify(o.seller_account_id, 'order', 'New order #' || o.order_no || ' from ' || coalesce(v_name, 'a buyer'), public.order_lines_text(o.lines, o.currency), '/app/biz?tool=' || (case (select persona_tier from accounts where user_id = o.seller_account_id) when 'farmer' then 'farm-orders' when 'shop' then 'online-store' else 'sales-orders' end));
  perform public.order_email(o, 'We received your order #' || o.order_no,
    'Thank you — ' || public.sender_name(o.seller_account_id) || E' received your order.\n\n' || public.order_lines_text(o.lines, o.currency) || E'\n\nTotal ' || o.total || ' ' || o.currency ||
    E'\n\nYou will get an email when it is confirmed. Payment is by invoice; nothing is charged now.');
  for s in select id from subscribers where account_id = o.seller_account_id and lower(email) = lower(v_email) and status = 'confirmed' loop
    perform public.start_runs(o.seller_account_id, s.id, 'first_order');
  end loop;
  return to_jsonb(o);
end $$;

commit;

notify pgrst, 'reload schema';
