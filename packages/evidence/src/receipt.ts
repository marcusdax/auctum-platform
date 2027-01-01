import { addMoney, compareMoney, formatScaledToMoney, parseMoneyToScaled, type DecimalString } from "../../domain/src/money.ts";
import { block, findOverclaim, findPii, type Block } from "./blocks.ts";
import { leafHash } from "./merkle.ts";

/**
 * Value Receipt: what AUCTUM did, what it cost, who was paid and how to check it.
 * Issued for economic events (lot released, fee charged), never for raw clicks.
 */
export type LineKind = "AUCTUM_FEE" | "PARTNER_SHARE" | "PASS_THROUGH" | "WAIVED_FEE";
export type SourceClass = "asserted" | "witnessed" | "measured" | "derived";

export interface ReceiptLine {
  code: string;
  label: string;
  kind: LineKind;
  amountUsd: string;
  /** Role, never a person's name. */
  payeeRole: string;
  feeRuleVersion?: string;
}
export interface EvidenceRef {
  id: string;
  label: string;
  sourceClass: SourceClass;
  sha256: string;
}
export interface BenefitClaim {
  label: string;
  unit: string;
  /** Measured before AUCTUM and after. Without both, the benefit is shown in words with no number. */
  baseline: string | null;
  observed: string | null;
  method: string | null;
}
export interface ValueReceiptInput {
  receiptId: string;
  tenantId: string;
  partnerId: string;
  action: string;
  lotId: string | null;
  containerId: string | null;
  occurredAt: string;
  payerTotalUsd: string;
  lines: ReceiptLine[];
  evidence: EvidenceRef[];
  benefits: BenefitClaim[];
  /** Anyone paid for an introduction. Null means nobody was. */
  referral: { beneficiaryRole: string; lineCode: string; shownToPayer: boolean } | null;
}
export interface ValueReceipt {
  status: "READY" | "BLOCKED";
  blocks: Block[];
  totals: {
    payerTotalUsd: DecimalString;
    auctumRevenueUsd: DecimalString;
    partnerShareUsd: DecimalString;
    passThroughUsd: DecimalString;
    waivedUsd: DecimalString;
    auctumShareOfTotalPct: DecimalString;
  };
  benefits: { label: string; display: string; quantified: boolean }[];
  leafHash: string | null;
  working: { formulaVersion: "value-receipt-v1.0"; inputs: ValueReceiptInput };
}

const ZERO = "0.0000";
const norm = (v: string) => formatScaledToMoney(parseMoneyToScaled(v));

export function buildValueReceipt(input: ValueReceiptInput): ValueReceipt {
  const blocks: Block[] = [];
  const sum = (kind: LineKind) => input.lines.filter((l) => l.kind === kind).reduce((a, l) => addMoney(a, l.amountUsd), ZERO);
  const auctum = sum("AUCTUM_FEE");
  const partner = sum("PARTNER_SHARE");
  const pass = sum("PASS_THROUGH");
  const waived = sum("WAIVED_FEE");
  const charged = addMoney(addMoney(auctum, partner), pass);
  const total = norm(input.payerTotalUsd);

  if ((input.lotId === null) === (input.containerId === null)) {
    blocks.push(block("OBJECT_AMBIGUOUS", "A receipt must point to one lot or one container, not both and not neither.", "Set exactly one of lotId and containerId."));
  }
  if (input.lines.some((l) => parseMoneyToScaled(l.amountUsd) < 0n)) {
    blocks.push(block("NEGATIVE_LINE", "A line has a negative amount, which can hide a fee inside a total.", "Issue a separate credit receipt that supersedes this one."));
  }
  if (compareMoney(charged, total) !== 0) {
    blocks.push(block("TOTAL_MISMATCH", `Lines add up to ${charged} USD but the payer is charged ${total} USD.`, "Add the missing line or correct the total. Every dollar needs a named payee."));
  }
  for (const l of input.lines) {
    if ((l.kind === "AUCTUM_FEE" || l.kind === "WAIVED_FEE") && !l.feeRuleVersion) {
      blocks.push(block("FEE_RULE_MISSING", `"${l.label}" has no fee rule version.`, "Attach the published fee rule that produced this amount."));
    }
  }
  if (input.evidence.length === 0) {
    blocks.push(block("EVIDENCE_MISSING", "No evidence is attached, so there is nothing to verify.", "Attach at least one sealed record."));
  }
  for (const e of input.evidence) {
    if (!/^[a-f0-9]{64}$/i.test(e.sha256)) {
      blocks.push(block("EVIDENCE_HASH_INVALID", `"${e.label}" has no valid SHA-256 digest.`, "Seal the record again and attach its digest."));
    }
  }
  if (input.referral && !input.referral.shownToPayer) {
    blocks.push(block("UNDISCLOSED_COMPENSATION", `The ${input.referral.beneficiaryRole} is paid for this introduction and the payer has not been told.`, "Show the payment to the payer before issuing the receipt."));
  }
  if (input.referral && !input.lines.some((l) => l.code === input.referral?.lineCode)) {
    blocks.push(block("REFERRAL_LINE_MISSING", "A referral payment is declared but no line shows it.", "Add the referral as its own line."));
  }
  const texts = [input.action, ...input.lines.flatMap((l) => [l.label, l.payeeRole]), ...input.evidence.map((e) => e.label), ...input.benefits.map((b) => b.label)];
  for (const t of texts) {
    const pii = findPii(t);
    if (pii) blocks.push(block("PII_IN_RECEIPT", `A label contains a ${pii === "coordinates" ? "farm location" : pii}.`, "Use the pseudonymous code instead."));
    const claim = findOverclaim(t);
    if (claim) blocks.push(block("CLAIM_NOT_PERMITTED", `"${claim}" claims more than the evidence can show.`, "Name the check and the rule version, for example: checked against rule pack 2027.1."));
  }

  const benefits = input.benefits.map((b) => {
    const quantified = b.baseline !== null && b.observed !== null && !!b.method;
    return {
      label: b.label,
      quantified,
      display: quantified ? `${b.baseline} to ${b.observed} ${b.unit} (${b.method})` : "Not measured yet",
    };
  });
  const totalScaled = parseMoneyToScaled(total);
  const pct = totalScaled > 0n ? formatScaledToMoney((parseMoneyToScaled(auctum) * 1000000n + totalScaled / 2n) / totalScaled) : ZERO;

  return {
    status: blocks.length === 0 ? "READY" : "BLOCKED",
    blocks,
    totals: { payerTotalUsd: total, auctumRevenueUsd: auctum, partnerShareUsd: partner, passThroughUsd: pass, waivedUsd: waived, auctumShareOfTotalPct: pct },
    benefits,
    leafHash: blocks.length === 0 ? leafHash(input) : null,
    working: { formulaVersion: "value-receipt-v1.0", inputs: input },
  };
}
