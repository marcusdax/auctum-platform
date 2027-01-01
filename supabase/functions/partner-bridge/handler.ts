// The Partner Bridge routes, kept apart from Deno.serve so the same code runs in tests.
//
//   POST  /events              record a stock receipt or shipment (operator or admin)
//   POST  /receipts            issue a Value Receipt (AUCTUM's own service only)
//   GET   /receipts/:id        read one receipt (?format=json|credential)
//   GET   /receipts/:id/proof  inclusion proof against the receipt tree (public)
//   GET   /export              everything this partner sent and was issued (NDJSON)
//
// A partner reports what happened. It can never write a receipt, because a receipt states
// AUCTUM's own fees and is exported with AUCTUM named as the issuer.
import {
  block, buildValueReceipt, canonicalJson, checkEvent, leafHash, parseJsonEvent, parseX12, toReceiptCredential,
  type Block, type ValueReceiptInput,
} from "../_shared/partner-bridge.ts";
import { fromHex, inclusionProof, rootOf, toHex } from "../_shared/merkle.ts";

export interface BridgeDeps {
  // deno-lint-ignore no-explicit-any
  db: any;
  userId: (req: Request) => Promise<string | null>;
  serviceKey: string | undefined;
  headers: Record<string, string>;
}
type Caller = { partnerId: string; canWrite: boolean; isService: boolean };

const PAGE = 1000; // the Data API returns at most this many rows per request
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handlePartnerBridge(req: Request, deps: BridgeDeps): Promise<Response> {
  const { db, headers } = deps;
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
  const refuse = (b: Block, status = 422) => reply(b, status);
  const notFound = () => refuse(block("NOT_FOUND", "There is no such record for this account.", "Check the address and the account you are using."), 404);
  const failed = (e: unknown) => {
    console.error("partner-bridge", e);
    return refuse(block("TEMPORARY_FAILURE", "The record could not be read or saved.", "Try again with the same Idempotency-Key. A retry is never counted twice."), 503);
  };

  /** Every row, a page at a time, so nothing is silently cut off at the row limit. */
  // deno-lint-ignore no-explicit-any
  async function all(query: () => any): Promise<Record<string, unknown>[]> {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await query().range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) return rows;
    }
  }

  async function caller(): Promise<Caller | Response> {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const asked = new URL(req.url).searchParams.get("partner");
    if (asked && !UUID.test(asked)) return refuse(block("PARTNER_INVALID", "partner must be a partner id.", "Pass ?partner= with the id shown in your account."), 400);
    if (!token) return refuse(block("SIGN_IN_REQUIRED", "No access token was sent.", "Send an Authorization: Bearer header."), 401);
    if (deps.serviceKey && token === deps.serviceKey) {
      if (!asked) return refuse(block("PARTNER_MISSING", "Service calls must name a partner.", "Pass ?partner= with the partner id."), 400);
      return { partnerId: asked, canWrite: true, isService: true };
    }
    const uid = await deps.userId(req);
    if (!uid) return refuse(block("SIGN_IN_REQUIRED", "The access token is not valid.", "Sign in again and retry."), 401);
    const { data, error } = await db.from("bridge_partner_members").select("partner_id,role").eq("user_id", uid);
    if (error) throw error;
    const mine = (data ?? []) as { partner_id: string; role: string }[];
    const hit = asked ? mine.find((m) => m.partner_id === asked) : mine[0];
    if (!hit) return refuse(block("NOT_A_MEMBER", "This account does not belong to that partner.", "Ask the partner's admin to add you."), 403);
    if (!asked && mine.length > 1) return refuse(block("PARTNER_AMBIGUOUS", "This account belongs to more than one partner.", "Pass ?partner= to say which one."), 400);
    return { partnerId: hit.partner_id, canWrite: hit.role === "operator" || hit.role === "admin", isService: false };
  }

  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    const parts = new URL(req.url).pathname.split("/").filter(Boolean);
    const at = parts.indexOf("partner-bridge");
    const [route, id, sub, extra] = at >= 0 ? parts.slice(at + 1) : parts;
    if (extra) return notFound();

    // Public: anyone can check a receipt against the tree without an account.
    if (req.method === "GET" && route === "receipts" && id && sub === "proof") {
      if (!UUID.test(id)) return notFound();
      const rows = await all(() => db.from("value_receipts").select("id,leaf_hash").order("issued_at").order("id"));
      const index = rows.findIndex((r) => r.id === id);
      if (index < 0) return notFound();
      const leaves = rows.map((r) => fromHex(r.leaf_hash as string));
      return reply({ leaf: rows[index].leaf_hash, index, treeSize: leaves.length, proof: (await inclusionProof(leaves, index)).map(toHex), root: toHex(await rootOf(leaves)) });
    }

    const known = (req.method === "POST" && !id && (route === "events" || route === "receipts"))
      || (req.method === "GET" && ((route === "export" && !id) || (route === "receipts" && id && !sub)));
    if (!known) return notFound();
    const who = await caller();
    if (who instanceof Response) return who;

    if (route === "export") {
      const events = await all(() => db.from("bridge_partner_events").select("*").eq("partner_id", who.partnerId).order("received_at").order("id"));
      const receipts = await all(() => db.from("value_receipts").select("*").eq("partner_id", who.partnerId).order("issued_at").order("id"));
      return new Response([...events, ...receipts].map((r) => JSON.stringify(r) + "\n").join(""), { headers: { ...headers, "Content-Type": "application/x-ndjson" } });
    }

    if (route === "events") {
      if (!who.canWrite) return refuse(block("ROLE_CANNOT_WRITE", "A viewer can read records but not send them.", "Ask the partner's admin for the operator role."), 403);
      const raw = await req.text();
      let parsed;
      if ((req.headers.get("Content-Type") ?? "").includes("edi-x12") || raw.trimStart().startsWith("ISA")) {
        parsed = parseX12(who.partnerId, raw.trimStart());
        const bad = parsed.ok ? checkEvent(parsed.event) : null;
        if (bad) return refuse(bad);
      } else {
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return refuse(block("BAD_JSON", "The body is not valid JSON.", "Send a JSON event or an X12 interchange.")); }
        parsed = parseJsonEvent(who.partnerId, req.headers.get("Idempotency-Key"), body);
      }
      if (!parsed.ok) return refuse(parsed.block);
      const e = parsed.event, hash = await leafHash(e);
      const replay = async () => {
        const { data, error } = await db.from("bridge_partner_events").select("leaf_hash").eq("partner_id", who.partnerId).eq("source", e.source).eq("control_number", e.controlNumber).maybeSingle();
        if (error) throw error;
        if (!data) return null;
        return data.leaf_hash === hash ? reply({ outcome: "DUPLICATE", leafHash: hash })
          : refuse(block("CONFLICTING_REPLAY", "A different message was already recorded under this key.", "Send the correction with a new key. The first message stays as it was."), 409);
      };
      const seen = await replay();
      if (seen) return seen;
      const { error } = await db.from("bridge_partner_events").insert({ partner_id: who.partnerId, source: e.source, control_number: e.controlNumber, kind: e.kind, payload: JSON.parse(canonicalJson(e)), leaf_hash: hash });
      if (error) {
        const raced = error.code === "23505" ? await replay() : null; // two retries landed together
        if (raced) return raced;
        throw error;
      }
      return reply({ outcome: "ACCEPTED", leafHash: hash }, 201);
    }

    if (req.method === "POST") {
      if (!who.isService) return refuse(block("RECEIPT_ISSUED_BY_AUCTUM", "Only AUCTUM can issue a receipt, because it states AUCTUM's own fees.", "Send the stock event. AUCTUM issues the receipt and you can read it here."), 403);
      let input: ValueReceiptInput;
      let receipt;
      try {
        input = { ...(await req.json()), tenantId: who.partnerId, partnerId: who.partnerId } as ValueReceiptInput;
        receipt = buildValueReceipt(input);
      } catch { return refuse(block("RECEIPT_INPUT_INVALID", "The receipt input is not valid JSON or a field has the wrong shape.", "Check amounts are decimal strings and every list is present.")); }
      if (receipt.status !== "READY") return reply({ status: "BLOCKED", blocks: receipt.blocks }, 422);
      const t = receipt.totals, sealed = receipt.working.inputs;
      const { data, error } = await db.from("value_receipts").insert({
        partner_id: who.partnerId, lot_ref: sealed.lotId, container_ref: sealed.containerId,
        payer_total_usd: t.payerTotalUsd, auctum_revenue_usd: t.auctumRevenueUsd, partner_share_usd: t.partnerShareUsd,
        pass_through_usd: t.passThroughUsd, waived_usd: t.waivedUsd, formula_version: receipt.working.formulaVersion,
        inputs: JSON.parse(canonicalJson(sealed)), leaf_hash: await leafHash(sealed),
      }).select().single();
      if (error?.code === "23505") return refuse(block("RECEIPT_EXISTS", "This exact receipt was already issued.", "Read the existing receipt instead."), 409);
      if (error) throw error;
      return reply(data, 201);
    }

    if (!UUID.test(id)) return notFound();
    const { data, error } = await db.from("value_receipts").select("*").eq("id", id).eq("partner_id", who.partnerId).maybeSingle();
    if (error) throw error;
    if (!data) return notFound();
    const format = new URL(req.url).searchParams.get("format") ?? "json";
    if (format === "json") return reply(data);
    if (format !== "credential") return refuse(block("FORMAT_NOT_SUPPORTED", "A receipt can be read as json or credential.", "Use one of those two formats."));
    // Rebuilt from the sealed inputs, so the totals shown are always the ones the hash covers.
    return reply(toReceiptCredential({ ...buildValueReceipt(data.inputs as ValueReceiptInput), leafHash: data.leaf_hash as string }, "did:web:auctum.coffee"));
  } catch (e) {
    return failed(e);
  }
}
