/**
 * Demurrage, Detention & Port Roll-Over Guard Engine.
 *
 * Grounding:
 * - Separates inside-terminal Demurrage from outside-terminal Detention & chassis split fees.
 * - arXiv:2510.09844v1 (Oct 2025) — Maritime Port Supply Chain Resilience: A Systematic Review.
 * - arXiv:2611.22705v1 (Nov 2026) — Route Optimization under Port Congestion and Carbon Reduction.
 *
 * House Rules: BigInt decimal money via money.ts, deterministic tiers, inline (reasonCode, reason, remedy).
 */

import { addMoney, formatScaledToMoney, parseMoneyToScaled, type DecimalString } from "./money.ts";

export interface DemurrageInput {
  iso6346: string;
  portUnlocode: string;
  carrierName: string;
  demurrageFreeDays: number;
  detentionFreeDays: number;
  daysInsideTerminal: number;
  daysOutGatedWithEquipment: number;
  tier1DailyUsd?: DecimalString; // Billable days 1-4
  tier2DailyUsd?: DecimalString; // Billable days 5-9
  tier3DailyUsd?: DecimalString; // Billable days 10+
  chassisDailyUsd?: DecimalString; // US chassis split daily rate (0 in EU carrier haulage)
  portCongestionIndex?: number; // 0..100
  customsCleared: boolean;
}

export interface BurnDayPoint {
  day: number;
  demurrageUsd: number;
  detentionUsd: number;
  cumulativeUsd: number;
}

export interface DemurrageResult {
  iso6346: string;
  portUnlocode: string;
  carrierName: string;
  demurrageBillableDays: number;
  detentionBillableDays: number;
  demurrageAccruedUsd: DecimalString;
  detentionAccruedUsd: DecimalString;
  chassisAccruedUsd: DecimalString;
  totalAccruedUsd: DecimalString;
  projected7dUsd: DecimalString;
  projected14dUsd: DecimalString;
  rollOverRiskPct: number;
  riskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE";
  burnSeries: BurnDayPoint[];
  negotiationBrief: string;
  reasonCode: string;
  reason: string;
  remedy: string;
  working: {
    formulaVersion: "demurrage-detention-guard-v1.0";
    demurrageFreeDays: number;
    detentionFreeDays: number;
    tier1DailyUsd: DecimalString;
    tier2DailyUsd: DecimalString;
    tier3DailyUsd: DecimalString;
    portCongestionIndex: number;
  };
}

function computeTieredCharge(
  billableDays: number,
  t1: bigint,
  t2: bigint,
  t3: bigint
): bigint {
  if (billableDays <= 0) return 0n;
  const d1 = BigInt(Math.min(4, billableDays));
  const d2 = BigInt(Math.min(5, Math.max(0, billableDays - 4)));
  const d3 = BigInt(Math.max(0, billableDays - 9));
  return d1 * t1 + d2 * t2 + d3 * t3;
}

export function evaluateDemurrageAndDetention(input: DemurrageInput): DemurrageResult {
  const t1Str = input.tier1DailyUsd ?? "145.0000";
  const t2Str = input.tier2DailyUsd ?? "230.0000";
  const t3Str = input.tier3DailyUsd ?? "340.0000";
  const chassisStr = input.chassisDailyUsd ?? "0.0000";

  const t1 = parseMoneyToScaled(t1Str);
  const t2 = parseMoneyToScaled(t2Str);
  const t3 = parseMoneyToScaled(t3Str);
  const chassisDaily = parseMoneyToScaled(chassisStr);

  const demFree = Math.max(0, Math.round(input.demurrageFreeDays));
  const detFree = Math.max(0, Math.round(input.detentionFreeDays));
  const inTerm = Math.max(0, Math.round(input.daysInsideTerminal));
  const outGate = Math.max(0, Math.round(input.daysOutGatedWithEquipment));

  const demBillable = Math.max(0, inTerm - demFree);
  const detBillable = Math.max(0, outGate - detFree);

  const demScaled = computeTieredCharge(demBillable, t1, t2, t3);
  const detScaled = computeTieredCharge(detBillable, (t1 * 80n) / 100n, (t2 * 85n) / 100n, (t3 * 90n) / 100n);
  const chassisScaled = BigInt(outGate) * chassisDaily;

  const demurrageAccruedUsd = formatScaledToMoney(demScaled);
  const detentionAccruedUsd = formatScaledToMoney(detScaled);
  const chassisAccruedUsd = formatScaledToMoney(chassisScaled);
  const totalAccruedUsd = addMoney(addMoney(demurrageAccruedUsd, detentionAccruedUsd), chassisAccruedUsd);

  // Project if container remains uncleared / unreturned for +7d and +14d
  const demProj7 = computeTieredCharge(Math.max(0, inTerm + (input.customsCleared ? 0 : 7) - demFree), t1, t2, t3);
  const detProj7 = computeTieredCharge(
    Math.max(0, outGate + (input.customsCleared ? 7 : 0) - detFree),
    (t1 * 80n) / 100n,
    (t2 * 85n) / 100n,
    (t3 * 90n) / 100n
  );
  const projected7dUsd = formatScaledToMoney(demProj7 + detProj7 + BigInt(outGate + (input.customsCleared ? 7 : 0)) * chassisDaily);

  const demProj14 = computeTieredCharge(Math.max(0, inTerm + (input.customsCleared ? 0 : 14) - demFree), t1, t2, t3);
  const detProj14 = computeTieredCharge(
    Math.max(0, outGate + (input.customsCleared ? 14 : 0) - detFree),
    (t1 * 80n) / 100n,
    (t2 * 85n) / 100n,
    (t3 * 90n) / 100n
  );
  const projected14dUsd = formatScaledToMoney(
    demProj14 + detProj14 + BigInt(outGate + (input.customsCleared ? 14 : 0)) * chassisDaily
  );

  // 14-day burn chart series from day 1..14
  const burnSeries: BurnDayPoint[] = [];
  for (let day = 1; day <= 14; day++) {
    const dBill = Math.max(0, day - demFree);
    const detDayBill = Math.max(0, Math.max(0, day - 4) - detFree);
    const dUsd = Number(formatScaledToMoney(computeTieredCharge(dBill, t1, t2, t3)));
    const tUsd = Number(
      formatScaledToMoney(computeTieredCharge(detDayBill, (t1 * 80n) / 100n, (t2 * 85n) / 100n, (t3 * 90n) / 100n))
    );
    burnSeries.push({
      day,
      demurrageUsd: Number(dUsd.toFixed(2)),
      detentionUsd: Number(tUsd.toFixed(2)),
      cumulativeUsd: Number((dUsd + tUsd).toFixed(2)),
    });
  }

  const congestion = Math.min(100, Math.max(0, Math.round(input.portCongestionIndex ?? 38)));
  const rollOverRiskPct = Math.min(
    95,
    Math.round(congestion * 0.55 + (!input.customsCleared ? 22 : 4) + (demBillable > 0 ? 12 : 0))
  );

  const daysUntilDemurrage = demFree - inTerm;
  const daysUntilDetention = detFree - outGate;

  let riskTier: DemurrageResult["riskTier"] = "ON_TRACK";
  let reasonCode = "FREE_TIME_WINDOW_HEALTHY";
  let reason = `Container ${input.iso6346} at ${input.portUnlocode} sits within free time (${Math.max(0, daysUntilDemurrage)}d demurrage / ${Math.max(0, daysUntilDetention)}d detention buffer).`;
  let remedy = "Pre-book drayage gate appointment and confirm empty-depot return slot 48h prior to last free day.";

  if (demBillable > 0 || detBillable > 0) {
    riskTier = "BREACHED_ESCALATE";
    reasonCode = demBillable > 0 ? "DEMURRAGE_PER_DIEM_ACTIVE" : "DETENTION_PER_DIEM_ACTIVE";
    reason = `Accrued $${totalAccruedUsd} ($${demurrageAccruedUsd} demurrage + $${detentionAccruedUsd} detention); 7-day unmitigated projection reaches $${projected7dUsd}.`;
    remedy = !input.customsCleared
      ? "Escalate customs release immediately, request retroactive terminal-congestion waiver from carrier desk, and dispatch priority drayage."
      : "Unstuff container at bonded warehouse today and return empty box to nominated depot before Tier 2/3 escalation.";
  } else if (daysUntilDemurrage <= 2 || daysUntilDetention <= 2 || (!input.customsCleared && inTerm >= 2)) {
    riskTier = "WARNING_48H";
    reasonCode = "LAST_FREE_DAY_48H_WARNING";
    reason = `Last Free Day expires within 48 hours at ${input.portUnlocode} (congestion index ${congestion}/100; 7d exposure $${projected7dUsd}).`;
    remedy = "File carrier free-time extension request citing terminal gate congestion and lock drayage chassis today.";
  }

  const negotiationBrief = `${input.carrierName} Desk Request (${input.iso6346} @ ${input.portUnlocode}): Request +5 combined D&D free days due to port congestion index ${congestion}/100 (current accrued $${totalAccruedUsd}; customsCleared=${input.customsCleared}).`;

  return {
    iso6346: input.iso6346.toUpperCase(),
    portUnlocode: input.portUnlocode.toUpperCase(),
    carrierName: input.carrierName,
    demurrageBillableDays: demBillable,
    detentionBillableDays: detBillable,
    demurrageAccruedUsd,
    detentionAccruedUsd,
    chassisAccruedUsd,
    totalAccruedUsd,
    projected7dUsd,
    projected14dUsd,
    rollOverRiskPct,
    riskTier,
    burnSeries,
    negotiationBrief,
    reasonCode,
    reason,
    remedy,
    working: {
      formulaVersion: "demurrage-detention-guard-v1.0",
      demurrageFreeDays: demFree,
      detentionFreeDays: detFree,
      tier1DailyUsd: t1Str,
      tier2DailyUsd: t2Str,
      tier3DailyUsd: t3Str,
      portCongestionIndex: congestion,
    },
  };
}
