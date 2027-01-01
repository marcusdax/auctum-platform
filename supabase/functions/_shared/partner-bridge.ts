// Partner Bridge deterministic core (Deno-safe mirror of packages/evidence).
//
// The Edge Function cannot import the workspace package, so this single file carries
// the byte-identical primitives it needs: canonical JSON, SHA-256 leaf hashing, the
// X12 944/945 reader + replay guard, the Value Receipt reconciler and the open-format
// exporters. KEEP IN SYNC with packages/evidence/src/{sha256,merkle,blocks,receipt,
// trustStack,bridge,exports}.ts and packages/domain/src/money.ts.
//
// House rules: decimal-string money, integer grams, code + reason + remedy on every
// block, nothing here moves stock or money.

/* ---------------------------------------------------------------- money core */

const SCALE = 10000n;
export type DecimalString = string;

export function parseMoneyToScaled(value: string): bigint {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!m) throw new Error(`Invalid decimal money string: "${value}"`);
  const sign = m[1] ? -1n : 1n;
  const whole = BigInt(m[2]);
  const frac = BigInt((m[3] ?? "").slice(0, 4).padEnd(4, "0"));
  return sign * (whole * SCALE + frac);
}
export function formatScaledToMoney(scaled: bigint): DecimalString {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  return `${neg ? "-" : ""}${abs / SCALE}.${(abs % SCALE).toString().padStart(4, "0")}`;
}
export const addMoney = (a: string, b: string): DecimalString => formatScaledToMoney(parseMoneyToScaled(a) + parseMoneyToScaled(b));
export const compareMoney = (a: string, b: string): -1 | 0 | 1 => {
  const x = parseMoneyToScaled(a), y = parseMoneyToScaled(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/* ------------------------------------------------------ canonical JSON + SHA */

const enc = new TextEncoder();

/** Sorted-key canonical JSON; floats refused. Byte-identical to packages/evidence/src/sha256.ts. */
export function canonicalJson(value: unknown): string {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error("Non-integer number cannot be sealed; use a decimal string or integer grams");
  }
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).filter((k) => obj[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function toHex(b: Uint8Array): string {
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** SHA-256(0x00 || canonicalJson(record)) — the same leaf the browser and phone compute. */
export async function leafHash(record: unknown): Promise<string> {
  const data = enc.encode(typeof record === "string" ? record : canonicalJson(record));
  const padded = new Uint8Array(data.length + 1);
  padded[0] = 0x00;
  padded.set(data, 1);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", padded)));
}

/* ------------------------------------------------------------------- blocks */

export interface Block { code: string; reason: string; remedy: string }
export const block = (code: string, reason: string, remedy: string): Block => ({ code, reason, remedy });

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]{2,}/;
const PHONE = /(?:\+?\d[\s().-]?){9,}\d/;
const OVERCLAIM = /\b(guarantee[ds]?|certified|EUDR[- ]compliant|deforestation[- ]free|risk[- ]free|immutable proof)\b/i;

/* -------------------------------------------------------------- X12 bridge */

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

const whole = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : NaN);

export function parseX12(tenantId: string, raw: string): ParseResult {
  if (!raw.startsWith("ISA") || raw.length < 106) return { ok: false, block: block("X12_ENVELOPE", "The message does not start with a full ISA header.", "Send the complete interchange, including ISA and IEA.") };
  const el = raw[3], seg = raw[105];
  const rows = raw.split(seg).map((s) => s.trim().split(el)).filter((r) => r[0]);
  const get = (id: string) => rows.find((r) => r[0] === id);
  const st = get("ST"), isa = get("ISA");
  const type = st?.[1];
  if (type !== "944" && type !== "945") return { ok: false, block: block("X12_UNSUPPORTED", `Transaction set ${type ?? "(none)"} is not supported.`, "Send a 944 receipt advice or a 945 shipping advice.") };
  const receipt = type === "944";
  const head = get(receipt ? "W17" : "W06"), tail = get(receipt ? "W14" : "W03");
  if (!head || !tail) return { ok: false, block: block("X12_INCOMPLETE", `The ${type} has no ${receipt ? "W17 or W14" : "W06 or W03"} segment.`, "Ask the partner to include the header and total segments.") };
  const date = receipt ? head[2] : head[3], reference = receipt ? head[3] : head[2];
  const items = rows.filter((r) => r[0] === (receipt ? "W07" : "W12")).map((r) => ({
    units: whole(receipt ? r[1] : r[3]),
    uom: (receipt ? r[2] : r[5]) ?? "",
    productId: (receipt ? r[5] : r[8]) ?? "",
  }));
  const totalUnits = whole(tail[1]);
  if (!items.length || items.some((i) => Number.isNaN(i.units) || !i.productId) || Number.isNaN(totalUnits) || !/^\d{8}$/.test(date ?? "") || !reference) {
    return { ok: false, block: block("X12_FIELD_INVALID", "A quantity, product, date or reference is missing or not a whole number.", "Check the partner's field mapping for this message.") };
  }
  const counted = items.reduce((n, i) => n + i.units, 0);
  if (counted !== totalUnits) return { ok: false, block: block("COUNT_MISMATCH", `Lines count ${counted} units but the total says ${totalUnits}.`, "Hold the lot and ask the warehouse to recount.") };
  return {
    ok: true,
    event: {
      tenantId, source: "x12", controlNumber: `${isa?.[13]?.trim()}/${st?.[2]}`, kind: receipt ? "stock.received" : "stock.shipped",
      reference, occurredOn: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, items, totalUnits,
    },
  };
}

const realDay = (s: unknown): s is string => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const code80 = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 80;

/** The checks every message passes, whichever format it arrived in. */
export function checkEvent(e: PartnerEvent): Block | null {
  if (!code80(e.controlNumber) || !code80(e.reference) || !realDay(e.occurredOn)) return block("EVENT_FIELD_INVALID", "The message key, reference or date is missing, too long or not a real date.", "Send a key and reference of 1 to 80 characters and a date as YYYY-MM-DD.");
  if (!e.items.length || e.items.some((i) => !code80(i.productId) || !code80(i.uom))) return block("EVENT_FIELD_INVALID", "A line has no product code or no unit of measure.", "Give every line a productId and a uom, such as BG for bags.");
  if (!Number.isSafeInteger(e.totalUnits) || e.totalUnits <= 0 || e.items.some((i) => !Number.isSafeInteger(i.units) || i.units <= 0)) return block("UNITS_INVALID", "Units must be whole numbers above zero.", "Send counted units only. To undo a message, send the opposite movement.");
  const counted = e.items.reduce((n, i) => n + i.units, 0);
  if (counted !== e.totalUnits) return block("COUNT_MISMATCH", `Lines count ${counted} units but the total says ${e.totalUnits}.`, "Hold the lot and ask the warehouse to recount.");
  // Long digit runs are normal here (SSCC, PO numbers), so only phone-shaped text is refused.
  const phone = /\+\d[\d\s().-]{7,}|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/;
  for (const v of [e.controlNumber, e.reference, ...e.items.flatMap((i) => [i.productId, i.uom])]) if (EMAIL.test(v) || phone.test(v)) return block("PII_IN_EVENT", "A code contains an email address or phone number.", "Use the pseudonymous code instead.");
  return null;
}

/** Read a JSON event. Nothing is coerced: a unit sent as text is refused, not guessed. */
export function parseJsonEvent(tenantId: string, idempotencyKey: string | null, body: unknown): ParseResult {
  const b = body as Partial<PartnerEvent> | null;
  if (!idempotencyKey) return { ok: false, block: block("IDEMPOTENCY_KEY_MISSING", "The Idempotency-Key header is missing.", "Send a key that is unique to this message, so a retry is never counted twice.") };
  if (!b || typeof b !== "object" || (b.kind !== "stock.received" && b.kind !== "stock.shipped")) return { ok: false, block: block("INVALID_KIND", "kind must be stock.received or stock.shipped.", "Send one of the two supported event kinds.") };
  if (!Array.isArray(b.items) || b.items.some((i) => !i || typeof i !== "object")) return { ok: false, block: block("EVENT_FIELD_INVALID", "items must be a list of lines.", "Send at least one line with productId, units and uom.") };
  const event = {
    tenantId, source: "api", controlNumber: idempotencyKey, kind: b.kind, reference: b.reference, occurredOn: b.occurredOn,
    items: b.items.map((i) => ({ productId: i.productId, units: i.units, uom: i.uom })), totalUnits: b.totalUnits,
  } as PartnerEvent;
  const bad = checkEvent(event);
  return bad ? { ok: false, block: bad } : { ok: true, event };
}

/** Units received minus units shipped can never be negative. */
export function unitsOnHand(events: PartnerEvent[], productId: string): { onHand: number; block: Block | null } {
  const count = (kind: PartnerEvent["kind"]) => events.filter((e) => e.kind === kind).flatMap((e) => e.items).filter((i) => i.productId === productId).reduce((n, i) => n + i.units, 0);
  const onHand = count("stock.received") - count("stock.shipped");
  return { onHand, block: onHand < 0 ? block("SHIPPED_MORE_THAN_RECEIVED", `${-onHand} more units left than arrived.`, "Check for a missing receipt or a mixed lot before releasing more.") : null };
}

/* -------------------------------------------------------------- value receipt */

export type LineKind = "AUCTUM_FEE" | "PARTNER_SHARE" | "PASS_THROUGH" | "WAIVED_FEE";
export interface ReceiptLine { code: string; label: string; kind: LineKind; amountUsd: string; payeeRole: string; feeRuleVersion?: string }
export interface ValueReceiptInput {
  receiptId: string; tenantId: string; partnerId: string; action: string; lotId: string | null; containerId: string | null;
  occurredAt: string; payerTotalUsd: string; lines: ReceiptLine[];
  evidence: { id: string; label: string; sourceClass: string; sha256: string }[];
  benefits: { label: string; unit: string; baseline: string | null; observed: string | null; method: string | null }[];
  referral: { beneficiaryRole: string; lineCode: string; shownToPayer: boolean } | null;
}
export interface ValueReceipt {
  status: "READY" | "BLOCKED"; blocks: Block[];
  totals: { payerTotalUsd: string; auctumRevenueUsd: string; partnerShareUsd: string; passThroughUsd: string; waivedUsd: string; auctumShareOfTotalPct: string };
  leafHash: string | null; working: { formulaVersion: "value-receipt-v1.0"; inputs: ValueReceiptInput };
}

const ZERO = "0.0000";
export function buildValueReceipt(input: ValueReceiptInput): ValueReceipt {
  const blocks: Block[] = [];
  const sum = (kind: LineKind) => input.lines.filter((l) => l.kind === kind).reduce((a, l) => addMoney(a, l.amountUsd), ZERO);
  const auctumAmount = sum("AUCTUM_FEE"), partner = sum("PARTNER_SHARE"), pass = sum("PASS_THROUGH"), waived = sum("WAIVED_FEE");
  const charged = addMoney(addMoney(auctumAmount, partner), pass);
  const total = formatScaledToMoney(parseMoneyToScaled(input.payerTotalUsd));
  if ((input.lotId === null) === (input.containerId === null)) blocks.push(block("OBJECT_AMBIGUOUS", "A receipt must point to one lot or one container, not both and not neither.", "Set exactly one of lotId and containerId."));
  if (input.lines.some((l) => parseMoneyToScaled(l.amountUsd) < 0n)) blocks.push(block("NEGATIVE_LINE", "A line has a negative amount, which can hide a fee inside a total.", "Issue a separate credit receipt that supersedes this one."));
  if (compareMoney(charged, total) !== 0) blocks.push(block("TOTAL_MISMATCH", `Lines add up to ${charged} USD but the payer is charged ${total} USD.`, "Add the missing line or correct the total. Every dollar needs a named payee."));
  for (const l of input.lines) if ((l.kind === "AUCTUM_FEE" || l.kind === "WAIVED_FEE") && !l.feeRuleVersion) blocks.push(block("FEE_RULE_MISSING", `"${l.label}" has no fee rule version.`, "Attach the published fee rule that produced this amount."));
  if (input.evidence.length === 0) blocks.push(block("EVIDENCE_MISSING", "No evidence is attached, so there is nothing to verify.", "Attach at least one sealed record."));
  for (const e of input.evidence) if (!/^[a-f0-9]{64}$/i.test(e.sha256)) blocks.push(block("EVIDENCE_HASH_INVALID", `"${e.label}" has no valid SHA-256 digest.`, "Seal the record again and attach its digest."));
  if (input.referral && !input.referral.shownToPayer) blocks.push(block("UNDISCLOSED_COMPENSATION", `The ${input.referral.beneficiaryRole} is paid for this introduction and the payer has not been told.`, "Show the payment to the payer before issuing the receipt."));
  if (input.referral && !input.lines.some((l) => l.code === input.referral?.lineCode)) blocks.push(block("REFERRAL_LINE_MISSING", "A referral payment is declared but no line shows it.", "Add the referral as its own line."));
  for (const t of [input.action, ...input.lines.flatMap((l) => [l.label, l.payeeRole]), ...input.evidence.map((e) => e.label)]) {
    if (EMAIL.test(t)) blocks.push(block("PII_IN_RECEIPT", "A label contains an email address.", "Use the pseudonymous code instead."));
    if (PHONE.test(t)) blocks.push(block("PII_IN_RECEIPT", "A label contains a phone number.", "Use the pseudonymous code instead."));
    if (OVERCLAIM.test(t)) blocks.push(block("CLAIM_NOT_PERMITTED", `"${OVERCLAIM.exec(t)![0]}" claims more than the evidence can show.`, "Name the check and the rule version, for example: checked against rule pack 2027.1."));
  }
  const totalScaled = parseMoneyToScaled(total);
  const pct = totalScaled > 0n ? formatScaledToMoney((parseMoneyToScaled(auctumAmount) * 1000000n + totalScaled / 2n) / totalScaled) : ZERO;
  const clean = { ...input, payerTotalUsd: total };
  return {
    status: blocks.length ? "BLOCKED" : "READY",
    blocks,
    totals: { payerTotalUsd: total, auctumRevenueUsd: auctumAmount, partnerShareUsd: partner, passThroughUsd: pass, waivedUsd: waived, auctumShareOfTotalPct: pct },
    leafHash: null, // filled by the caller (async leafHash)
    working: { formulaVersion: "value-receipt-v1.0", inputs: clean },
  };
}

/* ----------------------------------------------------------------- exports */

export function toEpcisEvent(e: PartnerEvent, opts: { eventTime: string; offset: string; locationUri: string; productUri: (id: string) => string }) {
  const received = e.kind === "stock.received";
  return {
    "@context": ["https://ref.gs1.org/standards/epcis/2.0.0/epcis-context.jsonld"],
    type: "EPCISDocument", schemaVersion: "2.0", creationDate: opts.eventTime,
    epcisBody: { eventList: [{ type: "ObjectEvent", eventTime: opts.eventTime, eventTimeZoneOffset: opts.offset, action: "OBSERVE", bizStep: received ? "receiving" : "shipping", disposition: received ? "in_progress" : "in_transit", bizLocation: { id: opts.locationUri }, quantityList: e.items.map((i) => ({ epcClass: opts.productUri(i.productId), quantity: i.units })) }] },
  };
}
export function toReceiptCredential(r: ValueReceipt, issuer: string) {
  if (r.status !== "READY" || !r.leafHash) throw new Error("A blocked receipt cannot be exported as a credential");
  const i = r.working.inputs;
  return {
    "@context": ["https://www.w3.org/ns/credentials/v2"], type: ["VerifiableCredential"], issuer, validFrom: i.occurredAt,
    credentialSubject: { id: `urn:auctum:${i.lotId ? "lot" : "container"}:${i.lotId ?? i.containerId}`, receiptId: i.receiptId, action: i.action, receiptLeafHash: r.leafHash, totals: r.totals, evidence: i.evidence.map((e) => ({ id: e.id, sourceClass: e.sourceClass, sha256: e.sha256 })) },
  };
}
