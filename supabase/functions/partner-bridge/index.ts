// partner-bridge — the read-only Partner Bridge API (docs/partner-bridge/openapi.yaml).
//
// A partner sends what already happened in its own system and gets back evidence
// and a receipt. There is no endpoint that releases stock, moves money or changes
// the partner's records.
//
//   POST  /events              record a stock receipt or shipment (JSON or X12 944/945)
//   POST  /receipts            build a Value Receipt
//   GET   /receipts/:id        read one receipt (?format=json|epcis|credential)
//   GET   /receipts/:id/proof  inclusion proof against the receipt tree (public)
//   GET   /export              everything this partner sent and was issued (NDJSON)
//
// House rule: writes go through the service-role client; a partner member's identity
// is resolved from their JWT via bridge_partner_members. Replays are harmless.
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import {
  block, buildValueReceipt, canonicalJson, leafHash, parseX12, toEpcisEvent, toReceiptCredential,
  type PartnerEvent, type ValueReceiptInput,
} from "../_shared/partner-bridge.ts";
import { fromHex, inclusionProof, rootOf, toHex } from "../_shared/merkle.ts";

const headers = { ...corsHeaders, "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };

type Resolved = { partnerId: string } | { error: string; status: number };

async function resolvePartner(req: Request, db: ReturnType<typeof admin>): Promise<Resolved> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return { error: "Missing Authorization header.", status: 401 };
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    const p = new URL(req.url).searchParams.get("partner");
    if (!p) return { error: "Service-role calls must pass ?partner=<uuid>.", status: 400 };
    return { partnerId: p };
  }
  const user = await userFromRequest(req);
  if (!user) return { error: "Invalid bearer token.", status: 401 };
  const { data } = await db.from("bridge_partner_members").select("partner_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (!data) return { error: "You are not a member of any bridge partner.", status: 403 };
  return { partnerId: data.partner_id as string };
}

function problem(code: string, reason: string, remedy: string, status = 422): Response {
  return json({ code, reason, remedy }, status);
}

/** An X12 body is an interchange, not a JSON object. */
async function parseEventBody(partnerId: string, req: Request): Promise<{ ok: true; event: PartnerEvent } | { ok: false; block: { code: string; reason: string; remedy: string } }> {
  const ct = req.headers.get("Content-Type") ?? "";
  const raw = await req.text();
  if (ct.includes("edi-x12") || raw.trimStart().startsWith("ISA")) {
    return parseX12(partnerId, raw);
  }
  const body = JSON.parse(raw || "{}") as Partial<PartnerEvent>;
  if (body.kind !== "stock.received" && body.kind !== "stock.shipped") {
    return { ok: false, block: block("INVALID_KIND", "kind must be stock.received or stock.shipped.", "Send one of the two supported event kinds.") };
  }
  if (!body.reference || !body.occurredOn || !Array.isArray(body.items) || !body.items.length || typeof body.totalUnits !== "number") {
    return { ok: false, block: block("INCOMPLETE_EVENT", "reference, occurredOn, items and totalUnits are required.", "Complete the event before sending it.") };
  }
  const event: PartnerEvent = {
    tenantId: partnerId, source: "api", controlNumber: req.headers.get("Idempotency-Key") ?? `${body.reference}-${body.occurredOn}`,
    kind: body.kind, reference: body.reference, occurredOn: body.occurredOn,
    items: body.items.map((i) => ({ productId: String(i.productId), units: Number(i.units), uom: String(i.uom ?? "") })),
    totalUnits: body.totalUnits,
  };
  return { ok: true, event };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const db = admin();
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  // path looks like: /functions/v1/partner-bridge/events -> strip the function name
  const i = parts.indexOf("partner-bridge");
  const rest = i >= 0 ? parts.slice(i + 1) : parts;

  // ── GET /export ──────────────────────────────────────────────────────────
  if (req.method === "GET" && rest[0] === "export") {
    const r = await resolvePartner(req, db);
    if ("error" in r) return json({ error: r.error }, r.status);
    const [ev, rc] = await Promise.all([
      db.from("bridge_partner_events").select("*").eq("partner_id", r.partnerId).order("received_at"),
      db.from("value_receipts").select("*").eq("partner_id", r.partnerId).order("issued_at"),
    ]);
    const nd = [...(ev.data ?? []).map((x) => JSON.stringify(x)), ...(rc.data ?? []).map((x) => JSON.stringify(x))].join("\n") + "\n";
    return new Response(nd, { headers: { ...headers, "Content-Type": "application/x-ndjson" } });
  }

  // ── POST /events ─────────────────────────────────────────────────────────
  if (req.method === "POST" && rest[0] === "events") {
    const r = await resolvePartner(req, db);
    if ("error" in r) return json({ error: r.error }, r.status);
    const parsed = await parseEventBody(r.partnerId, req).catch(() => ({ ok: false, block: block("BAD_JSON", "The body is not valid JSON.", "Send a JSON event or an X12 interchange.") }));
    if (!parsed.ok) return problem(parsed.block.code, parsed.block.reason, parsed.block.remedy);
    const hash = await leafHash(parsed.event);
    const existing = await db.from("bridge_partner_events").select("leaf_hash").eq("partner_id", r.partnerId).eq("source", parsed.event.source).eq("control_number", parsed.event.controlNumber).maybeSingle();
    if (existing.data) {
      return json({ outcome: existing.data.leaf_hash === hash ? "DUPLICATE" : "CONFLICT", leafHash: hash }, existing.data.leaf_hash === hash ? 200 : 409);
    }
    const { error } = await db.from("bridge_partner_events").insert({
      partner_id: r.partnerId, source: parsed.event.source, control_number: parsed.event.controlNumber,
      kind: parsed.event.kind, payload: JSON.parse(canonicalJson(parsed.event)), leaf_hash: hash,
    });
    if (error) return json({ error: error.message }, 500);
    return json({ outcome: "ACCEPTED", leafHash: hash }, 201);
  }

  // ── POST /receipts ───────────────────────────────────────────────────────
  if (req.method === "POST" && rest[0] === "receipts") {
    const r = await resolvePartner(req, db);
    if ("error" in r) return json({ error: r.error }, r.status);
    const input = (await req.json().catch(() => null)) as ValueReceiptInput | null;
    if (!input) return problem("BAD_JSON", "The body is not valid JSON.", "Send a Value Receipt input.");
    input.tenantId = r.partnerId;
    const receipt = buildValueReceipt(input);
    if (receipt.status !== "READY") return json({ status: "BLOCKED", blocks: receipt.blocks }, 422);
    const hash = await leafHash(receipt.working.inputs);
    const { data, error } = await db.from("value_receipts").insert({
      partner_id: r.partnerId, lot_ref: input.lotId, container_ref: input.containerId,
      payer_total_usd: receipt.totals.payerTotalUsd, auctum_revenue_usd: receipt.totals.auctumRevenueUsd,
      partner_share_usd: receipt.totals.partnerShareUsd, pass_through_usd: receipt.totals.passThroughUsd,
      waived_usd: receipt.totals.waivedUsd, formula_version: receipt.working.formulaVersion,
      inputs: JSON.parse(canonicalJson(receipt.working.inputs)), leaf_hash: hash,
    }).select().single();
    if (error) return json({ error: error.message }, 500);
    return json({ ...data, leafHash: hash }, 201);
  }

  // ── GET /receipts/:id and /receipts/:id/proof ────────────────────────────
  if (req.method === "GET" && rest[0] === "receipts" && rest[1]) {
    const id = rest[1];
    if (rest[2] === "proof") {
      // Public: an inclusion proof against the receipt tree, verifiable without an account.
      const { data: receipts } = await db.from("value_receipts").select("id,leaf_hash").order("issued_at").order("id");
      const leaves = (receipts ?? []).map((x) => x.leaf_hash as string);
      const idx = leaves.indexOf(leaves.find((_, k) => (receipts![k].id as string) === id) ?? "");
      const target = await db.from("value_receipts").select("leaf_hash").eq("id", id).maybeSingle();
      if (!target.data || idx < 0) return json({ error: "not found" }, 404);
      const bytes = leaves.map(fromHex);
      const root = toHex(await rootOf(bytes));
      const proof = (await inclusionProof(bytes, idx)).map(toHex);
      return json({ leaf: target.data.leaf_hash, index: idx, treeSize: leaves.length, proof, root });
    }
    const r = await resolvePartner(req, db);
    if ("error" in r) return json({ error: r.error }, r.status);
    const { data } = await db.from("value_receipts").select("*").eq("id", id).eq("partner_id", r.partnerId).maybeSingle();
    if (!data) return json({ error: "not found" }, 404);
    const format = url.searchParams.get("format") ?? "json";
    if (format === "epcis") {
      const e = data.inputs as unknown as { event?: PartnerEvent };
      if (!e?.event) return json({ error: "This receipt has no source event to export as EPCIS." }, 422);
      return json(toEpcisEvent(e.event, { eventTime: data.issued_at as string, offset: "Z", locationUri: "urn:auctum:site", productUri: (p) => `urn:auctum:${p}` }));
    }
    if (format === "credential") {
      const rc = { status: "READY" as const, leafHash: data.leaf_hash as string, totals: { payerTotalUsd: data.payer_total_usd as string, auctumRevenueUsd: data.auctum_revenue_usd as string, partnerShareUsd: data.partner_share_usd as string, passThroughUsd: data.pass_through_usd as string, waivedUsd: data.waived_usd as string, auctumShareOfTotalPct: "0.0000" }, blocks: [], working: { formulaVersion: "value-receipt-v1.0" as const, inputs: data.inputs as ValueReceiptInput } };
      return json(toReceiptCredential(rc, "did:web:auctum.coffee"));
    }
    return json(data);
  }

  return json({ error: "not found" }, 404);
});
