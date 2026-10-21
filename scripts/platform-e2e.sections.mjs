// Sections of scripts/platform-e2e.mjs, one per embedded project. Each gets the
// shared context (http/rest/rpc/fn/sql helpers, user factory, ok()).
import { randomUUID } from "node:crypto";

const linkFrom = (html, a) => {
  const m = html.match(new RegExp(`href="([^"]*email-link\\?a=${a}[^"]*)"`)) ?? html.match(new RegExp(`src="([^"]*email-link\\?a=${a}[^"]*)"`));
  return m ? m[1].replace(/&amp;/g, "&") : null;
};

export default [
  {
    name: "email",
    async run({ http, rest, rpc, fn, sql, user, run, ok }) {
      console.log("2. listmonk — opt-in, sending, tracking, unsubscribe, schedules");
      const shop = await user("mailshop", "shop", "shop_business");
      const other = await user("othershop", "shop", "shop_business");
      const pro = await user("proshop", "shop", "shop_pro");
      const worker = (token = shop.token) => fn("email-worker", { method: "POST", token, body: {} });

      const sub = (await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `linh-${run}@inbox.test`, name: "Linh", attribs: { visits: 3, spend: 60, favorite: "Flat White", last_visit: new Date().toISOString().slice(0, 10) } } })).json?.[0];
      ok(sub?.status === "unconfirmed", "a new subscriber starts unconfirmed");
      const optin = (await rest(`email_queue?subscriber_id=eq.${sub.id}&kind=eq.optin`, { token: shop.token })).json;
      ok(optin?.length === 1 && /confirm/i.test(optin[0].subject), "adding them queues a confirmation email automatically");
      ok((await rest(`email_queue?subscriber_id=eq.${sub.id}`, { token: other.token })).json?.length === 0, "another shop cannot see that queue");
      const anonWorker = await http("/functions/v1/email-worker", { method: "POST", body: {} });
      ok(anonWorker.status === 403 || anonWorker.status === 401, "the worker refuses anonymous callers", anonWorker.status);
      const w1 = (await worker()).json;
      ok(w1?.sent >= 1 && w1.provider === "log", "the worker delivers it (log provider in development)", w1);
      const sentOptin = (await rest(`email_queue?id=eq.${optin[0].id}`, { token: shop.token })).json[0];
      ok(sentOptin.status === "sent" && /CONFIRM SUBSCRIPTION/.test(sentOptin.rendered_html), "rendered HTML carries a confirm button");
      const confirm = linkFrom(sentOptin.rendered_html, "v");
      const bad = await fetch(confirm.replace(/q=[^&]+/, `q=${randomUUID()}`));
      ok(bad.status === 400, "an edited confirm link is rejected");
      const conf = await fetch(confirm);
      ok(conf.status === 200 && /confirmed/i.test(await conf.text()), "the signed confirm link confirms");
      ok(sql(`select status from subscribers where id = '${sub.id}'`) === "confirmed", "subscriber is confirmed in the database");

      const sub2 = (await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `jonas-${run}@inbox.test`, name: "Jonas", status: "confirmed", attribs: { visits: 12, spend: 210, favorite: "Espresso", last_visit: new Date().toISOString().slice(0, 10) } } })).json?.[0];
      await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `never-${run}@inbox.test`, name: "Never", attribs: {} } });

      const badCamp = (await rest("campaigns", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Bad", subject: "Hi", body: "{{ .Subscriber.attribs.nope }} {{ .Unknown }}", segment: "confirmed" } })).json[0];
      const badSend = await rpc("enqueue_campaign", { p_campaign: badCamp.id }, shop.token);
      ok(badSend.status >= 400 && /unknown merge tags/.test(badSend.text), "unknown merge tags block the send before anything queues", badSend.text);
      ok(sql(`select count(*) from email_queue where campaign_id = '${badCamp.id}'`) === "0", "nothing was queued for it");

      const camp = (await rest("campaigns", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Lot arrival", subject: "{{ .Subscriber.name }}, LOT 26-007 is in", body: "Your {{ .Subscriber.attribs.favorite }} is waiting. Story: https://auctum.example/scan/26-007", segment: "confirmed" } })).json[0];
      ok((await rpc("enqueue_campaign", { p_campaign: camp.id }, other.token)).status >= 400, "another shop cannot send it");
      ok((await rpc("enqueue_campaign", { p_campaign: camp.id }, pro.token)).status >= 400, "a Shop Pro account cannot send campaigns");
      const send = (await rpc("enqueue_campaign", { p_campaign: camp.id }, shop.token)).json;
      ok(send?.queued === 2, "two confirmed subscribers queued; the unconfirmed one is never mailed", send);
      ok((await rpc("enqueue_campaign", { p_campaign: camp.id }, shop.token)).json?.duplicate === true, "re-sending is blocked");
      const q2 = (await rest(`email_queue?campaign_id=eq.${camp.id}&order=to_name`, { token: shop.token })).json;
      ok(q2[0].subject === "Jonas, LOT 26-007 is in" && q2[1].body.startsWith("Your Flat White is waiting"), "merge tags rendered per recipient on the server");
      const w2 = (await worker()).json;
      ok(w2.sent >= 2, "worker sends the campaign", w2);
      const dels = (await rest(`campaign_deliveries?campaign_id=eq.${camp.id}`, { token: shop.token })).json;
      ok(dels.length === 2 && dels.every((d) => d.status === "sent" && d.sent_at), "per-recipient delivery log says sent");

      const msg = (await rest(`email_queue?campaign_id=eq.${camp.id}&to_name=eq.Linh`, { token: shop.token })).json[0];
      const open = await fetch(linkFrom(msg.rendered_html, "o"));
      ok(open.headers.get("content-type") === "image/gif", "open pixel answers with a GIF");
      const click = linkFrom(msg.rendered_html, "c");
      const tampered = await fetch(click.replace(/u=[^&]+/, "u=https%3A%2F%2Fevil.example"), { redirect: "manual" });
      ok(tampered.status === 400, "a click link pointing somewhere else is refused (no open redirect)");
      const go = await fetch(click, { redirect: "manual" });
      ok(go.status === 302 && go.headers.get("location") === "https://auctum.example/scan/26-007", "click redirects to the real target");
      const d1 = (await rest(`campaign_deliveries?id=eq.${msg.delivery_id}`, { token: shop.token })).json[0];
      ok(d1.opened_at && d1.clicked_at, "open and click recorded on the delivery");
      const pts = (await rest(`contact_points?subscriber_id=eq.${sub.id}`, { token: shop.token })).json[0];
      ok(pts?.points > 0, "engagement earns lead points from the shop's rules", pts);

      const unsub = linkFrom(msg.rendered_html, "u");
      ok(/List-Unsubscribe|Unsubscribe/.test(msg.rendered_html) && !!unsub, "every campaign mail carries a signed unsubscribe link");
      const oneClick = await fetch(unsub, { method: "POST" });
      ok(oneClick.status === 204, "RFC 8058 one-click unsubscribe works");
      ok(sql(`select status from subscribers where id = '${sub.id}'`) === "unsubscribed", "subscriber is unsubscribed");
      const camp2 = (await rest("campaigns", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Next", subject: "Hi {{ .Subscriber.name }}", body: "Hello", segment: "confirmed" } })).json[0];
      ok((await rpc("enqueue_campaign", { p_campaign: camp2.id }, shop.token)).json?.queued === 1, "the unsubscribed address is left out of the next send");

      const future = new Date(Date.now() + 3600e3).toISOString();
      const sched = (await rest("campaigns", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Later", subject: "Later", body: "Later", segment: "confirmed", send_at: future } })).json[0];
      ok((await rpc("enqueue_campaign", { p_campaign: sched.id }, shop.token)).json?.status === "scheduled", "a future send_at schedules the campaign");
      sql(`update campaigns set send_at = now() - interval '1 minute' where id = '${sched.id}'`);
      sql("select public.automation_tick()");
      ok(sql(`select status from campaigns where id = '${sched.id}'`) === "sent" && sql(`select count(*) from email_queue where campaign_id = '${sched.id}'`) === "1", "the scheduler releases it when due");

      console.log("3. Mautic — automations run on real events");
      const welcome = (await rest("campaigns", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Welcome", subject: "Welcome, {{ .Subscriber.name }}", body: "Glad you are here.", segment: "confirmed" } })).json[0];
      const auto = (await rest("automations", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Welcome series", trigger: "subscribed", active: true, nodes: [{ kind: "send", campaign_id: welcome.id }, { kind: "wait", days: 2 }, { kind: "condition", field: "visits", op: ">=", value: 2 }, { kind: "points", delta: 5 }] } })).json[0];
      const newbie = (await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `amara-${run}@inbox.test`, name: "Amara", status: "confirmed", attribs: { visits: 3, phone: "+84 90 111 2222" } } })).json[0];
      const runRow = (await rest(`automation_runs?subscriber_id=eq.${newbie.id}`, { token: shop.token })).json;
      ok(runRow.length === 1 && runRow[0].automation_id === auto.id, "confirming a contact starts the 'subscribed' automation");
      const t1 = (await rpc("automation_tick_mine", {}, shop.token)).json;
      ok(t1.emailsQueued >= 1, "the runner sends step 1", t1);
      const r1 = (await rest(`automation_runs?id=eq.${runRow[0].id}`, { token: shop.token })).json[0];
      ok(r1.status === "waiting" && new Date(r1.due_at) > new Date(Date.now() + 86400e3), "… then waits 2 days");
      ok((await rpc("automation_tick_mine", {}, pro.token)).status >= 400, "a Shop Pro account cannot run automations");
      sql(`update automation_runs set due_at = now() - interval '1 minute' where id = '${r1.id}'`);
      await rpc("automation_tick_mine", {}, shop.token);
      const r2 = (await rest(`automation_runs?id=eq.${r1.id}`, { token: shop.token })).json[0];
      ok(r2.status === "done", "condition passes (3 visits ≥ 2) and the run completes", r2);
      ok(Number(sql(`select points from contact_points where subscriber_id = '${newbie.id}'`)) >= 5, "points are persisted");

      const fv = (await rest("automations", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "First visit thanks", trigger: "first_visit", active: true, nodes: [{ kind: "send", campaign_id: welcome.id }] } })).json[0];
      const walker = (await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `walkin-${run}@inbox.test`, name: "Walk-in", status: "confirmed", attribs: { visits: 0, phone: "0901 333 444" } } })).json[0];
      const card = (await rest("loyalty_cards", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), phone: "0901333444", holder: "Walk-in" } })).json[0];
      await rest("stamp_events", { method: "POST", token: shop.token, body: { card_id: card.id, delta: 1, staff: "till", nonce: `n-${run}` } });
      ok(sql(`select attribs->>'visits' from subscribers where id = '${walker.id}'`) === "1", "a loyalty stamp counts as a visit for the subscriber with that phone");
      ok(sql(`select count(*) from automation_runs where automation_id = '${fv.id}' and subscriber_id = '${walker.id}'`) === "1", "… which starts the 'first visit' automation");

      const winback = (await rest("automations", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), name: "Win back", trigger: "lapsed_30d", active: true, nodes: [{ kind: "send", campaign_id: welcome.id }] } })).json[0];
      const lapsed = (await rest("subscribers", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), email: `gone-${run}@inbox.test`, name: "Gone", status: "confirmed", attribs: { visits: 5, last_visit: new Date(Date.now() - 40 * 86400e3).toISOString().slice(0, 10) } } })).json[0];
      const t3 = (await rpc("automation_tick_mine", {}, shop.token)).json;
      ok(t3.lapsedEntered >= 1 && sql(`select count(*) from automation_runs where automation_id = '${winback.id}' and subscriber_id = '${lapsed.id}'`) === "1", "no visit in 30 days enters the win-back automation", t3);
      await rpc("automation_tick_mine", {}, shop.token);
      ok(sql(`select count(*) from automation_runs where automation_id = '${winback.id}' and subscriber_id = '${lapsed.id}'`) === "1", "… once per lapse, not every tick");
    },
  },
  {
    name: "referrals",
    async run({ rest, rpc, sql, user, run, ok }) {
      console.log("4. refref — ?ref= capture, claim, automatic conversion");
      const shop = await user("refshop", "shop", "shop_pro");
      const code = `LEDGER-T${run.slice(-5).toUpperCase()}`;
      // phones unique per run (national numbers: the last 9 digits)
      const n9 = String(Date.now()).slice(-7);
      const ref = `+84 90 ${n9}`, cust = `+84 91 ${n9}`, custLocal = `091${n9}`;
      await rest("referral_codes", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), referrer_name: "Amara Okafor", referrer_phone: ref, code } });
      const look = (await rpc("referral_lookup", { p_code: code.toLowerCase() })).json;
      ok(look?.referrer === "Amara" && !JSON.stringify(look).includes(n9), "anyone can look the code up — first name only, never the phone", look);
      ok((await rpc("claim_referral", { p_code: code, p_name: "Self", p_phone: `090${n9}` })).json?.status === "self", "the referrer cannot refer themselves");
      const claim = (await rpc("claim_referral", { p_code: code, p_name: "Bao Tran", p_phone: cust, p_path: "/scan/26-007" })).json;
      ok(claim?.status === "claimed", "a visitor claims from the landing page without logging in", claim);
      ok((await rpc("claim_referral", { p_code: code, p_name: "Bao again", p_phone: custLocal })).json?.status === "already_referred", "the same phone cannot be referred twice");
      const ev = (await rest("referral_events?source=eq.link", { token: shop.token })).json;
      ok(ev?.length === 1 && ev[0].converted_at === null, "the shop sees the pending link referral");
      const card = (await rest("loyalty_cards", { method: "POST", token: shop.token, body: { shop_id: randomUUID(), phone: custLocal, holder: "Bao Tran" } })).json[0];
      ok((await rpc("claim_referral", { p_code: code, p_name: "Other", p_phone: custLocal })).json?.status !== "claimed", "existing customers cannot be claimed");
      await rest("stamp_events", { method: "POST", token: shop.token, body: { card_id: card.id, delta: 1, staff: "till", nonce: `r-${run}` } });
      const after = (await rest(`referral_events?id=eq.${ev[0].id}`, { token: shop.token })).json[0];
      ok(after.converted_at && after.reward_issued, "the new customer's first stamp converts the referral automatically");
      const refCard = (await rest(`loyalty_cards?holder=eq.Amara Okafor`, { token: shop.token })).json[0];
      ok(refCard?.stamps === 1, "the referrer's card gains a stamp (created if they had none)", refCard);
      await rest("stamp_events", { method: "POST", token: shop.token, body: { card_id: card.id, delta: 1, staff: "till", nonce: `r2-${run}` } });
      ok((await rest(`loyalty_cards?id=eq.${refCard.id}`, { token: shop.token })).json[0].stamps === 1, "the reward is paid once");
      ok(sql(`select count(*) from referral_events where code_id = (select id from referral_codes where code = '${code}')`) === "1", "one referral row in total");
    },
  },
  {
    name: "trillian",
    async run({ http, rest, fn, sql, sqlErr, user, run, ok }) {
      console.log("5. Trillian — append-only log, Ed25519-signed tree heads");
      const m = await import(new URL("../src/lib/merkle.ts", import.meta.url).href);
      const leavesNow = async () => {
        const out = [];
        for (let from = 0; ; from += 1000) {
          const r = (await http(`/rest/v1/transparency_log?select=seq,leaf&order=seq&offset=${from}&limit=1000`)).json;
          out.push(...r.map((x) => x.leaf));
          if (r.length < 1000) return out;
        }
      };
      const hashesOf = async (ls) => Promise.all(ls.map((l) => m.leafHash(m.canonicalJson(l))));
      const pub = (await fn("tree-head", { method: "GET" })).json;
      ok(pub?.publicKey?.crv === "Ed25519" && /^dev-[0-9a-f]{16}$/.test(pub.keyId), "anyone can fetch the Ed25519 public key (development keys are labelled dev-)", pub);
      const anon = await http("/functions/v1/tree-head", { method: "POST", headers: { Authorization: "" }, body: {} });
      ok(anon.status === 403, "an anonymous caller cannot ask for a signature", anon.status);
      const u = await user("auditor", "consumer");
      const s1 = (await fn("tree-head", { method: "POST", token: u.token, body: {} })).json;
      ok(s1?.head?.signature && s1.head.key_id === pub.keyId, "a member requests a signed head", s1);
      const leaves = await leavesNow();
      const hs = await hashesOf(leaves);
      ok(s1.head.tree_size === leaves.length && s1.head.root_hash === m.toHex(await m.rootOf(hs)), "the signed root matches the root recomputed independently from the public log");
      const key = await crypto.subtle.importKey("jwk", pub.publicKey, { name: "Ed25519" }, false, ["verify"]);
      const stmt = `auctum-transparency-log-v1
${s1.head.tree_size}
${s1.head.root_hash}
${new Date(s1.head.signed_at).toISOString()}`;
      const sigOk = await crypto.subtle.verify({ name: "Ed25519" }, key, Uint8Array.from(atob(s1.head.signature), (c) => c.charCodeAt(0)), new TextEncoder().encode(stmt));
      ok(sigOk, "the Ed25519 signature verifies over the published statement");
      const forged = stmt.replace(s1.head.root_hash, "00".repeat(32));
      ok(!(await crypto.subtle.verify({ name: "Ed25519" }, key, Uint8Array.from(atob(s1.head.signature), (c) => c.charCodeAt(0)), new TextEncoder().encode(forged))), "… and fails for a forged root");
      ok((await fn("tree-head", { method: "POST", token: u.token, body: {} })).json?.duplicate === true, "re-signing an unchanged log returns the same head");
      ok((await rest("tree_heads", { method: "POST", token: u.token, body: { tree_size: 1, root_hash: "ab" } })).status >= 400, "no client can write a tree head");

      ok(/append-only/.test(sqlErr("update transparency_log set leaf = '{}' where seq = 1") ?? ""), "log rows cannot be edited — not even by the database owner");
      ok(/append-only/.test(sqlErr("delete from transparency_log where seq = 1") ?? ""), "… or deleted");
      ok(/append-only/.test(sqlErr("update certificates set score_pct = 100") ?? ""), "certificates are immutable");
      ok(/append-only/.test(sqlErr("update recipe_versions set notes = 'x'") ?? ""), "roast-recipe versions are immutable (Artisan)");
      ok(/append-only/.test(sqlErr("update tree_heads set root_hash = 'x'") ?? ""), "tree heads are immutable");

      const badge = (await rest("trust_badges", { method: "POST", body: { entity_type: "lot", entity_id: randomUUID(), badge_type: "origin", status: "pending", hash: "h", created_at: new Date().toISOString() } })).json?.[0];
      sql(`update trust_badges set status = 'verified' where id = '${badge.id}'`);
      const revs = sql(`select string_agg(revision || ':' || (leaf->>'status'), ',' order by revision) from transparency_log where ref_id = '${badge.id}'`);
      ok(revs === "1:pending,2:verified", "a badge status change appends a new leaf; the old one stays", revs);
      const farmer = await user("logfarmer", "farmer");
      const fl = (await rest("farm_logs", { method: "POST", token: farmer.token, body: { owner_id: farmer.id, log_type: "observation", name: "Leaf rust 2%", status: "done" } })).json?.[0];
      ok(/^[0-9a-f]{64}$/.test(fl?.hash ?? "") && sql(`select count(*) from transparency_log where ref_id = '${fl.id}'`) === "1", "a farm log is SHA-256-hashed and appended (farmOS)", fl);
      const s2 = (await fn("tree-head", { method: "POST", token: u.token, body: {} })).json;
      const leaves2 = await leavesNow();
      const hs2 = await hashesOf(leaves2);
      ok(s2.head.tree_size === s1.head.tree_size + 3, "the next head covers the 3 new leaves", { a: s1.head.tree_size, b: s2.head.tree_size });
      const proof = await m.consistencyProof(hs2, s1.head.tree_size);
      ok(await m.verifyConsistency(s1.head.tree_size, hs2.length, m.fromHex(s1.head.root_hash), m.fromHex(s2.head.root_hash), proof), "consistency proof: the new head extends the old one — nothing was rewritten");
    },
  },
  {
    name: "commerce",
    async run({ rest, rpc, sql, sqlErr, user, run, ok }) {
      console.log("6. Medusa — price lists at checkout; ERPNext — award → order, supplier quotes, green inventory");
      const seller = await user("seller", "roaster", "roaster_pro");
      const buyer = await user("buyer", "shop", "shop_pro");
      const sellerProfile = sql(`select profile_id from accounts where user_id = '${seller.id}'`);
      const listing = (await rest("listings", { method: "POST", body: { seller_id: sellerProfile, listing_type: "lot", title: `Test lot ${run}`, price_per_kg: 20, quantity_kg: 1000, min_commit_kg: 1, status: "active" } })).json[0];
      await rest("price_lists", { method: "POST", token: seller.token, body: { owner_id: randomUUID(), name: "Wholesale cafés", customer_group: "wholesale", discount_pct: 10, min_kg: 50 } });
      await rest("price_lists", { method: "POST", token: seller.token, body: { owner_id: randomUUID(), name: "Co-op", customer_group: "coop", discount_pct: 20, min_kg: 200 } });
      ok((await rpc("quote_price", { p_listing: listing.id, p_qty: 60 }, buyer.token)).json?.unitPerKg === 20, "a buyer in no group pays the listing price");
      ok((await rpc("add_group_member", { p_group: "wholesale", p_email: buyer.email }, buyer.token)).status >= 400, "only a seller on a plan manages groups");
      const add = (await rpc("add_group_member", { p_group: "Wholesale", p_email: buyer.email }, seller.token)).json;
      ok(add?.status === "added", "the seller adds the buyer to their wholesale group by email", add);
      ok((await rpc("add_group_member", { p_group: "coop", p_email: `nobody-${run}@x.test` }, seller.token)).json?.status === "no_account", "unknown emails are reported, not invented");
      const q10 = (await rpc("quote_price", { p_listing: listing.id, p_qty: 10 }, buyer.token)).json;
      const q60 = (await rpc("quote_price", { p_listing: listing.id, p_qty: 60 }, buyer.token)).json;
      ok(q10.unitPerKg === 20 && q60.unitPerKg === 18 && q60.priceList === "Wholesale cafés", "the list applies once its minimum is met", { q10, q60 });
      ok((await rpc("quote_price", { p_listing: listing.id, p_qty: 300 }, buyer.token)).json?.unitPerKg === 18, "groups the buyer is not in never apply (co-op stays out)");
      const order = (await rest("orders", { method: "POST", token: buyer.token, body: { listing_id: listing.id, quantity_kg: 60, unit_price: 1, status: "placed", handoff_log: [] } })).json?.[0];
      ok(order?.unit_price === 18 && order.discount_pct === 10 && order.base_unit_price === 20 && order.account_id === buyer.id, "checkout is priced by the database — the $1 the client sent is ignored", order);

      const farmer = await user("supplier", "farmer");
      const farmerProfile = sql(`select profile_id from accounts where user_id = '${farmer.id}'`);
      const lot = (await rest("lots", { method: "POST", body: { owner_id: farmerProfile, name: `Supplier lot ${run}`, origin: "Lâm Đồng", quantity_kg: 900 } })).json[0];
      for (const b of ["origin", "quality", "quality"]) await rest("trust_badges", { method: "POST", body: { entity_type: "lot", entity_id: lot.id, badge_type: b, status: "verified", hash: "h" } });
      const rfq = (await rest("rfqs", { method: "POST", token: seller.token, body: { buyer_id: sellerProfile, title: "Washed 84+", spec: "≤ 11.5 %", qty_kg: 600, needed_by: "2026-12-01" } })).json[0];
      const q1 = (await rest("rfq_quotes", { method: "POST", token: farmer.token, body: { rfq_id: rfq.id, supplier_label: "", supplier_id: farmer.id, price_per_kg: 9.4, lead_days: 21, verified_badges: 5 } })).json?.[0];
      ok(q1?.verified_badges === 2 && q1.supplier_label === "supplier", "a supplier's verified badges are counted from the ledger (2), not typed in (5)", q1);
      const stranger = await user("stranger", "farmer");
      const q2 = (await rest("rfq_quotes", { method: "POST", token: stranger.token, body: { rfq_id: rfq.id, supplier_label: "Cheap", supplier_id: stranger.id, price_per_kg: 4, lead_days: 5, verified_badges: 5 } })).json?.[0];
      ok(q2?.verified_badges === 0, "an unverified supplier gets 0 badges");
      const bad = await rpc("award_rfq", { p_rfq: rfq.id, p_quote: q2.id }, seller.token);
      ok(bad.status >= 400 && /unverified/.test(bad.text), "an unverified supplier cannot be awarded");
      ok((await rpc("award_rfq", { p_rfq: rfq.id, p_quote: q1.id }, buyer.token)).status >= 400, "only the RFQ's buyer can award it");
      const aw = (await rpc("award_rfq", { p_rfq: rfq.id, p_quote: q1.id }, seller.token)).json;
      ok(aw?.status === "awarded" && aw.totalUsd === 5640, "the award goes through", aw);
      const po = sql(`select quantity_kg || '|' || unit_price || '|' || status || '|' || (rfq_id = '${rfq.id}') from orders where id = '${aw.orderId}'`);
      ok(po === "600|9.40|placed|true", "… and creates the purchase order in the pipeline", po);
      ok((await rpc("award_rfq", { p_rfq: rfq.id, p_quote: q1.id }, seller.token)).json?.duplicate === true, "awarding twice is refused");

      const insp = (await rest("quality_inspections", { method: "POST", token: seller.token, body: { lot_id: lot.id, inspector: "QC", moisture_pct: 11.2, water_activity: 0.6, defects_cat1: 0, defects_cat2: 2, screen_size: 16, verdict: "accepted", received_kg: 600 } })).json?.[0];
      ok(!!insp, "intake inspection filed with received kilos");
      const inv = (await rest(`green_inventory?lot_id=eq.${lot.id}`, { token: seller.token })).json;
      ok(inv?.length === 1 && inv[0].kg === 600 && inv[0].kind === "receipt" && inv[0].source === "inspection", "an accepted inspection posts the receipt to green inventory", inv);
      ok((await rest("green_inventory", { method: "POST", token: seller.token, body: { lot_id: lot.id, kind: "receipt", kg: 999, source: "manual" } })).status >= 400, "receipts come only from inspections");
      ok((await rest("green_inventory", { method: "POST", token: seller.token, body: { lot_id: lot.id, kind: "roast", kg: -120, note: "R-23 batch" } })).status === 201, "a roast takes 120 kg out");
      const over = await rest("green_inventory", { method: "POST", token: seller.token, body: { lot_id: lot.id, kind: "roast", kg: -1000 } });
      ok(over.status >= 400 && /on hand/.test(over.text), "cannot roast more than is on hand", over.text);
      ok(sql(`select sum(kg) from green_inventory where lot_id = '${lot.id}'`) === "480.00", "on hand = 480 kg");
      ok(/append-only/.test(sqlErr(`update green_inventory set kg = 1 where lot_id = '${lot.id}'`) ?? ""), "inventory moves are never edited — a correction is another move");
    },
  },
  {
    name: "pos",
    async run({ rest, rpc, fn, sql, sqlErr, user, run, ok }) {
      console.log("7. OSPOS / Odoo — tenders, receipts, voids, refunds, shift close, offline-safe charges");
      const shop = await user("posshop", "shop", "shop_pro");
      const free = await user("posfree", "shop");
      const esp = sql("select id from menu_items where sku = 'ESP-014' limit 1");
      const bag = sql("select id from menu_items where category = 'retail' limit 1");
      const bagSku = sql(`select sku from menu_items where id = '${bag}'`);
      const lines = [{ menu_item_id: esp, qty: 2, price: 0.01 }, { menu_item_id: bag, qty: 1, price: 0.01 }];
      ok((await rpc("pos_charge", { p_key: randomUUID(), p_lines: lines, p_tender: "card", p_cash: null, p_phone: null }, free.token)).status >= 400, "no plan, no register");
      await rpc("pos_open_shift", { p_float: 100 }, shop.token);
      const short = await rpc("pos_charge", { p_key: randomUUID(), p_lines: lines, p_tender: "cash", p_cash: 5, p_phone: null }, shop.token);
      ok(short.status >= 400 && /less than the total/.test(short.text), "cash tendered below the total is refused");
      const key = `offline-${run}`;
      const t1 = (await rpc("pos_charge", { p_key: key, p_lines: lines, p_tender: "cash", p_cash: 50, p_phone: null }, shop.token)).json;
      const expected = 2 * 4.5 + Number(sql(`select price from menu_items where id = '${bag}'`));
      ok(Number(t1?.subtotal) === expected, "menu prices win over the till's ($0.01 sent)", t1);
      ok(Number(t1.change_due) === Math.round((50 - Number(t1.total)) * 100) / 100 && t1.receipt_no === 1, "change due computed; receipt R1");
      for (let i = 0; i < 2; i++) await rpc("pos_charge", { p_key: key, p_lines: lines, p_tender: "cash", p_cash: 50, p_phone: null }, shop.token);
      ok(sql(`select count(*) from pos_tickets where account_id = '${shop.id}'`) === "1", "an offline charge synced three times is one ticket");
      ok(sql(`select count(*) from pos_sales where ticket_id = '${t1.id}'`) === "2", "one sales line per item (menu engineering)");
      ok(sql(`select sum(qty) from inventory_moves where note = 'POS receipt R1' and account_id = '${shop.id}'`) === "-1.000", "the retail bag moved out of stock");
      const t2 = (await rpc("pos_charge", { p_key: randomUUID(), p_lines: [{ menu_item_id: esp, qty: 3 }], p_tender: "card", p_cash: null, p_phone: null }, shop.token)).json;
      ok(t2.receipt_no === 2, "receipt numbers run on (R2)");
      const ref = await rpc("pos_refund", { p_ticket: t1.id, p_lines: [{ menu_item_id: bag, qty: 1 }], p_reason: "damaged bag" }, shop.token);
      ok(ref.json?.status === "partially_refunded", "partial refund of the bag", ref.text);
      ok(sql(`select sum(qty) from inventory_moves where account_id = '${shop.id}' and sku = '${bagSku}'`) === "0.000", "… which goes back to stock");
      ok((await rpc("pos_refund", { p_ticket: t1.id, p_lines: [{ menu_item_id: bag, qty: 1 }], p_reason: "again" }, shop.token)).status >= 400, "a line cannot be refunded twice");
      ok(sql(`select sum(qty) from pos_sales where ticket_id = '${t1.id}' and menu_item_id = '${bag}'`) === "0", "net units for the bag are zero after the refund (menu engineering stays honest)");
      const other = await user("posother", "shop", "shop_pro");
      ok((await rpc("pos_void", { p_ticket: t2.id, p_reason: "wrong order" }, other.token)).status >= 400, "another shop cannot void it");
      const v = await rpc("pos_void", { p_ticket: t2.id, p_reason: "rang twice" }, shop.token);
      ok(v.json?.status === "void", "voided within the shift", v.text);
      ok((await rpc("pos_email_receipt", { p_ticket: t1.id, p_email: `diner-${run}@inbox.test` }, shop.token)).json?.queued === true, "receipt emailed on request");
      await fn("email-worker", { method: "POST", token: shop.token, body: {} });
      const mail = (await rest(`email_queue?kind=eq.receipt&to_email=eq.diner-${run}@inbox.test&select=status,rendered_html`, { token: shop.token })).json?.[0];
      ok(mail?.status === "sent" && /Receipt R1/.test(mail.rendered_html) && !/a=o/.test(mail.rendered_html) && !/Unsubscribe/.test(mail.rendered_html), "receipt delivered as transactional mail (no tracking pixel, no list footer)");
      const z = (await rpc("pos_close_shift", { p_counted: 100 + Number(t1.total) - 30 }, shop.token)).json;
      ok(z?.tickets === 2 && z.voids === 1 && z.byTender.cash === Number(t1.total), "Z-report: tickets, voids, totals by tender", z);
      ok(typeof z.variance === "number" && typeof z.expectedCash === "number", "expected cash vs counted cash → variance");
      ok((await rpc("pos_void", { p_ticket: t1.id, p_reason: "late" }, shop.token)).status >= 400, "after close, voids are refused (refund instead)");
      ok(/closed shift/.test(sqlErr(`update pos_shifts set counted_cash = 0 where account_id = '${shop.id}'`) ?? ""), "a closed shift's Z-report cannot be edited");
    },
  },
];
