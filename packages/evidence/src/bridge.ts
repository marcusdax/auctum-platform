import { block, type Block } from "./blocks.ts";
import { leafHash } from "./merkle.ts";

/**
 * Partner Bridge: read a partner's own messages and turn them into evidence events.
 * Read-only by design. It never sends a release or changes the partner's stock.
 * Covers a small subset of ASC X12 944 (receipt) and 945 (shipment); each partner's
 * implementation guide must be mapped before production.
 */
export interface PartnerEvent {
  tenantId: string;
  source: "x12" | "api";
  controlNumber: string;
  kind: "stock.received" | "stock.shipped";
  reference: string;
  occurredOn: string;
  items: { productId: string; units: number; uom: string }[];
  totalUnits: number;
}
export type ParseResult = { ok: true; event: PartnerEvent } | { ok: false; block: Block };

const fail = (code: string, reason: string, remedy: string): ParseResult => ({ ok: false, block: block(code, reason, remedy) });
const whole = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : NaN);

export function parseX12(tenantId: string, raw: string): ParseResult {
  if (!raw.startsWith("ISA") || raw.length < 106) return fail("X12_ENVELOPE", "The message does not start with a full ISA header.", "Send the complete interchange, including ISA and IEA.");
  const el = raw[3];
  const seg = raw[105];
  const rows = raw.split(seg).map((s) => s.trim().split(el)).filter((r) => r[0]);
  const get = (id: string) => rows.find((r) => r[0] === id);
  const st = get("ST");
  const isa = get("ISA");
  const type = st?.[1];
  if (type !== "944" && type !== "945") return fail("X12_UNSUPPORTED", `Transaction set ${type ?? "(none)"} is not supported.`, "Send a 944 receipt advice or a 945 shipping advice.");
  const receipt = type === "944";
  const head = get(receipt ? "W17" : "W06");
  const tail = get(receipt ? "W14" : "W03");
  if (!head || !tail) return fail("X12_INCOMPLETE", `The ${type} has no ${receipt ? "W17 or W14" : "W06 or W03"} segment.`, "Ask the partner to include the header and total segments.");
  const date = receipt ? head[2] : head[3];
  const reference = receipt ? head[3] : head[2];
  const items = rows.filter((r) => r[0] === (receipt ? "W07" : "W12")).map((r) => ({
    units: whole(receipt ? r[1] : r[3]),
    uom: (receipt ? r[2] : r[5]) ?? "",
    productId: (receipt ? r[5] : r[8]) ?? "",
  }));
  const totalUnits = whole(tail[1]);
  if (!items.length || items.some((i) => Number.isNaN(i.units) || !i.productId) || Number.isNaN(totalUnits) || !/^\d{8}$/.test(date ?? "") || !reference) {
    return fail("X12_FIELD_INVALID", "A quantity, product, date or reference is missing or not a whole number.", "Check the partner's field mapping for this message.");
  }
  const counted = items.reduce((n, i) => n + i.units, 0);
  if (counted !== totalUnits) return fail("COUNT_MISMATCH", `Lines count ${counted} units but the total says ${totalUnits}.`, "Hold the lot and ask the warehouse to recount.");
  return {
    ok: true,
    event: {
      tenantId, source: "x12", controlNumber: `${isa?.[13]?.trim()}/${st?.[2]}`, kind: receipt ? "stock.received" : "stock.shipped",
      reference, occurredOn: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, items, totalUnits,
    },
  };
}

export type AcceptResult = { outcome: "ACCEPTED" | "DUPLICATE"; leafHash: string } | { outcome: "REJECTED"; block: Block };

/** In-memory reference of the replay rule. Production uses the unique index in the bridge_partner_events table. */
export class BridgeInbox {
  #seen = new Map<string, string>();
  accept(e: PartnerEvent): AcceptResult {
    const key = JSON.stringify([e.tenantId, e.source, e.controlNumber]);
    const hash = leafHash(e);
    const prior = this.#seen.get(key);
    if (prior === hash) return { outcome: "DUPLICATE", leafHash: hash };
    if (prior) return { outcome: "REJECTED", block: block("CONFLICTING_REPLAY", `Message ${e.controlNumber} was already received with different contents.`, "Send a correction under a new control number.") };
    this.#seen.set(key, hash);
    return { outcome: "ACCEPTED", leafHash: hash };
  }
}

/** Units received minus units shipped can never be negative. */
export function unitsOnHand(events: PartnerEvent[], productId: string): { onHand: number; block: Block | null } {
  const count = (kind: PartnerEvent["kind"]) => events.filter((e) => e.kind === kind).flatMap((e) => e.items).filter((i) => i.productId === productId).reduce((n, i) => n + i.units, 0);
  const onHand = count("stock.received") - count("stock.shipped");
  return { onHand, block: onHand < 0 ? block("SHIPPED_MORE_THAN_RECEIVED", `${-onHand} more units left than arrived.`, "Check for a missing receipt or a mixed lot before releasing more.") : null };
}
