// Track D — Cupper Pro sample claims (approved sprint plan, decision log item 1).
// Kept in its own module (instead of inside platform-e2e.sections.mjs) so the main
// sections file — which carries every other section — stays untouched. The runner
// appends these sections after the main list.
export default [
  {
    name: "sample_claims",
    async run({ rest, rpc, sql, user, run, ok }) {
      console.log("26. Cupper Pro samples — sample SKUs, 3-per-month claims, $0 orders, guards");
      const roaster = await user("sampleroaster", "roaster", "roaster_pro");
      const cupper = await user("samplecupper", "consumer", "cupper_pro");
      const uncert = await user("sampleuncert", "consumer", "cupper_pro");
      const plain = await user("sampleplain", "consumer");
      sql(`insert into edu_credentials (user_id, credential_type, expires_at) values ('${cupper.id}', 'CUPPER_TIER_1', now() + interval '300 days'), ('${plain.id}', 'CUPPER_TIER_2', now() + interval '300 days')`);

      // the roaster lists one sample SKU and one normal product
      const sample = (await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: `Cupping sample ${run}`, price: 0, unit: "100g", stock_qty: 40, status: "published", is_sample: true } })).json?.[0];
      const normal = (await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: `Retail bag ${run}`, price: 18, unit: "250g", stock_qty: 40, status: "published" } })).json?.[0];
      ok(sample?.is_sample === true && normal?.is_sample === false, "a seller flags a sample SKU on the product");
      ok((await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: "Priced sample", price: 5, unit: "100g", status: "published", is_sample: true } })).status >= 400, "a sample SKU must be priced $0 (the seller funds it)");
      ok((await rest(`products?id=eq.${sample.id}`, { token: plain.token })).json?.[0]?.is_sample === true, "visitors see the sample flag on the product");

      // allowance: 3 per calendar month for an active cupper_pro member
      const allowance = (await rpc("my_sample_allowance", {}, cupper.token)).json;
      ok(allowance?.eligible === true && allowance.limit === 3 && allowance.remaining === 3, "a certified Cupper Pro member starts the month with 3 claims", allowance);
      ok((await rpc("my_sample_allowance", {}, uncert.token)).json?.eligible === false, "… but only with an active CUPPER credential");
      ok((await rpc("my_sample_allowance", {}, plain.token)).json?.eligible === false, "… and only on the paid plan");
      ok((await rpc("my_sample_allowance", {})).json?.signed_in === false, "anonymous visitors get no allowance (signed out)");

      // guard matrix on claim_sample
      ok((await rpc("claim_sample", { p_product: sample.id })).status >= 400, "anonymous visitors cannot claim");
      ok((await rpc("claim_sample", { p_product: sample.id }, plain.token)).status >= 400, "a certified cupper without the plan cannot claim");
      ok((await rpc("claim_sample", { p_product: sample.id }, uncert.token)).status >= 400, "a subscriber without the credential cannot claim");
      ok((await rpc("claim_sample", { p_product: normal.id }, cupper.token)).status >= 400, "only sample SKUs can be claimed");
      ok((await rpc("claim_sample", { p_product: sample.id }, roaster.token)).status >= 400, "the seller cannot claim their own sample");

      // a successful claim: ledger row + $0 order + seller notification
      const claim = (await rpc("claim_sample", { p_product: sample.id }, cupper.token)).json;
      const month = new Date().toISOString().slice(0, 7);
      ok(claim?.status === "claimed" && !!claim.claimId && !!claim.orderId, "the claim goes through", claim);
      ok(sql(`select status || '|' || month || '|' || (order_id is not null) from sample_claims where id = '${claim.claimId}'`) === `claimed|${month}|t`, "the ledger row ties claim to order and month");
      ok(sql(`select channel || '|' || total || '|' || status || '|' || (buyer_account_id = '${cupper.id}') from sales_orders where id = '${claim.orderId}'`) === "sample|0.00|requested|t", "a $0 sample order is recorded for fulfilment (nothing is charged, no invoice)");
      ok(sql(`select count(*) from notifications where user_id = '${roaster.id}' and kind = 'order' and title like 'Sample claimed%'`) === "1", "the seller is notified to ship the sample");
      ok(sql(`select count(*) from email_queue where to_email = '${cupper.email}' and kind = 'receipt'`) === "0", "no invoice or receipt email for a $0 sample");

      // idempotency: re-claiming the same SKU in the same month returns the same claim
      const again = (await rpc("claim_sample", { p_product: sample.id }, cupper.token)).json;
      ok(again?.already === true && again.claimId === claim.claimId && again.orderId === claim.orderId, "re-claiming the same SKU this month is idempotent", again);
      ok(sql(`select count(*) from sample_claims where claimer_id = '${cupper.id}' and product_id = '${sample.id}' and status <> 'cancelled'`) === "1", "… one ledger row, not two");
      ok((await rpc("my_sample_allowance", {}, cupper.token)).json?.remaining === 2, "… and only one claim was counted");

      // the cap: three different SKUs, then the fourth is refused
      const s2 = (await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: `Sample B ${run}`, price: 0, unit: "100g", stock_qty: 40, status: "published", is_sample: true } })).json?.[0];
      const s3 = (await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: `Sample C ${run}`, price: 0, unit: "100g", stock_qty: 40, status: "published", is_sample: true } })).json?.[0];
      const s4 = (await rest("products", { method: "POST", token: roaster.token, body: { kind: "roasted", name: `Sample D ${run}`, price: 0, unit: "100g", stock_qty: 40, status: "published", is_sample: true } })).json?.[0];
      await rpc("claim_sample", { p_product: s2.id }, cupper.token);
      await rpc("claim_sample", { p_product: s3.id }, cupper.token);
      const fourth = await rpc("claim_sample", { p_product: s4.id }, cupper.token);
      ok(fourth.status >= 400 && /3 samples/.test(fourth.text), "the 4th claim in a calendar month is refused", fourth.text);
      ok((await rpc("my_sample_allowance", {}, cupper.token)).json?.remaining === 0, "the allowance reads 0 after three claims");

      // privacy: the seller sees claims on their own products; other members see none
      ok((await rest(`sample_claims?id=eq.${claim.claimId}`, { token: roaster.token })).json?.length === 1, "the seller sees who claimed their sample (fulfilment)");
      ok((await rest(`sample_claims?id=eq.${claim.claimId}`, { token: uncert.token })).json?.length === 0, "other members cannot read the ledger");
      ok((await rest("sample_claims", { method: "POST", token: cupper.token, body: { product_id: s4.id, seller_account_id: roaster.id, month: "2026-10-01" } })).status >= 400, "nobody writes the ledger directly — only claim_sample");

      // a roaster with no cupper credential but a cupper_pro plan still cannot claim
      sql(`insert into billing_subscriptions (user_id, plan_code, status, current_period_end) values ('${roaster.id}', 'cupper_pro', 'active', now() + interval '30 days') on conflict do nothing`);
      sql(`insert into edu_credentials (user_id, credential_type, expires_at) values ('${roaster.id}', 'CUPPER_PANEL', now() + interval '300 days')`);
      ok((await rpc("my_sample_allowance", {}, roaster.token)).json?.eligible === true, "any active CUPPER credential qualifies (CUPPER_PANEL included)");
    },
  },
];
