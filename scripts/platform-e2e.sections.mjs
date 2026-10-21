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
];
