/**
 * Warehouse Desk: the deterministic rules behind the warehouse products.
 *
 *  1. evaluateReleaseGate      may this lot leave the building, and if not, what fixes it
 *  2. measureReleaseClock      where the release window went, stage by stage
 *  3. quoteSplitPool           what a bag split really earns after labor, packaging and the tail
 *  4. planConsolidationWave    which releases share a pallet
 *  5. triageTailLot            what to do with a remainder before storage eats it
 *  6. summarizeStorageRecord   what the sensors can and cannot prove about a lot's stay
 *
 * House rules: decimal-string money, integer grams, code + reason + remedy on every block,
 * stored formulaVersion. Nothing here moves stock or money. Limits are inputs with stated
 * defaults, because each warehouse contract sets its own.
 */
import { isMoistureHeld, moistureHoldPoint } from "./moistureLimit.ts";
import { compareMoney, formatScaledToMoney, parseMoneyToScaled, type DecimalString } from "./money.ts";

export const WAREHOUSE_DESK_FORMULA_VERSION = "warehouse-desk-2027.2" as const;

export interface DeskBlock {
  code: string;
  reason: string;
  remedy: string;
  owner: "warehouse" | "importer" | "buyer" | "quality";
}

const int = (n: number, name: string, min = 0): number => {
  if (!Number.isSafeInteger(n) || n < min) throw new Error(`${name} must be a whole number of at least ${min}; received ${n}`);
  return n;
};
/** Dates need a time zone: the same text without one means different moments in Oakland and Houston. */
const ms = (iso: string, name: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.exec(iso);
  const t = Date.parse(iso);
  if (!m || !Number.isFinite(t)) throw new Error(`${name} needs a full date, time and time zone: ${iso}`);
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (day.getUTCMonth() !== +m[2] - 1 || day.getUTCDate() !== +m[3]) throw new Error(`${name} is not a real calendar date: ${iso}`);
  return t;
};
const limit = (n: number, name: string): number => {
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive number; received ${n}`);
  return n;
};
const money = (v: string, name: string): bigint => {
  const s = parseMoneyToScaled(v);
  if (s < 0n) throw new Error(`${name} cannot be negative: ${v}`);
  return s;
};
const roundDiv = (a: bigint, b: bigint): bigint => (a + b / 2n) / b;

/* ------------------------------------------------------------------ 1. release gate */

export interface ReleaseGateInput {
  lotId: string;
  /** Who owns the lot in the warehouse's records, and who signed this release. */
  ownerAccountId: string;
  releaseSignedByAccountId: string | null;
  bagsOnFloor: number;
  bagsInRecord: number;
  bagsRequested: number;
  bagsCommittedElsewhere: number;
  moisturePct: number | null;
  waterActivity: number | null;
  maxMoisturePct?: number; // contract limit, 11 to 13. Without one the hold point is 12.5
  maxWaterActivity?: number; // default 0.70
  onClaimHold: boolean;
  paymentCleared: boolean;
}

export interface ReleaseGateResult {
  lotId: string;
  decision: "RELEASE" | "HOLD";
  blocks: DeskBlock[];
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

/** Returns every block at once, so the floor fixes a lot in one pass instead of one refusal at a time. */
export function evaluateReleaseGate(i: ReleaseGateInput): ReleaseGateResult {
  const floor = int(i.bagsOnFloor, "bagsOnFloor");
  const record = int(i.bagsInRecord, "bagsInRecord");
  const want = int(i.bagsRequested, "bagsRequested", 1);
  const taken = int(i.bagsCommittedElsewhere, "bagsCommittedElsewhere");
  const maxM = moistureHoldPoint(i.maxMoisturePct);
  const maxA = limit(i.maxWaterActivity ?? 0.7, "maxWaterActivity");
  if (!i.ownerAccountId) throw new Error(`Lot ${i.lotId} has no owner on record.`);
  const blocks: DeskBlock[] = [];
  const add = (code: string, owner: DeskBlock["owner"], reason: string, remedy: string) => blocks.push({ code, reason, remedy, owner });

  if (!i.releaseSignedByAccountId)
    add("RELEASE_NOT_SIGNED", "importer", "The owner of this lot has not signed a release.", "Ask the owner to sign the release in the portal.");
  else if (i.releaseSignedByAccountId !== i.ownerAccountId)
    add("RELEASE_WRONG_OWNER", "importer", "The release was signed by an account that does not own this lot.", "Check the lot number. Only the owner on record can release it.");
  if (floor !== record)
    add("COUNT_MISMATCH", "warehouse", `The floor count is ${floor} bags and the record says ${record}.`, "Recount, then have two people sign the correction.");
  const free = Math.min(floor, record) - taken;
  if (want > free)
    add("NOT_ENOUGH_FREE_BAGS", "warehouse", `The release asks for ${want} bags and ${Math.max(0, free)} are free.`, "Lower the quantity or cancel another commitment on this lot.");
  // Anything other than a clear "no claim" or "paid" holds the lot. A missing value is not a pass.
  if (i.onClaimHold !== false) add("CLAIM_HOLD", "quality", "This lot has an open quality or weight claim, or its claim status is unknown.", "Close the claim before any bag leaves.");
  const real = (v: number | null): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
  if (!real(i.moisturePct) || !real(i.waterActivity))
    add("CONDITION_NOT_MEASURED", "quality", "Moisture or water activity has no reading on file.", "Take both readings and attach them to the lot.");
  else if (isMoistureHeld(i.moisturePct, i.maxMoisturePct) || i.waterActivity >= maxA)
    add("CONDITION_OUT_OF_RANGE", "quality", `Moisture ${i.moisturePct}% and water activity ${i.waterActivity} are outside the contract limits of ${maxM}% and ${maxA}.`, "Hold the lot and send a sample to the lab.");
  if (i.paymentCleared !== true) add("PAYMENT_NOT_CLEARED", "buyer", "Payment for this release has not cleared.", "Wait for the seller's payment confirmation, or ask the seller to approve credit.");

  return { lotId: i.lotId, decision: blocks.length ? "HOLD" : "RELEASE", blocks, formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION };
}

/* ----------------------------------------------------------------- 2. release clock */

export const RELEASE_STAGES = ["requested", "signed", "picked", "staged", "loaded"] as const;
export type ReleaseStage = (typeof RELEASE_STAGES)[number];

export interface ReleaseClockResult {
  elapsedMinutes: number;
  targetMinutes: number;
  minutesLeft: number;
  status: "ON_TIME" | "AT_RISK" | "LATE";
  done: boolean;
  /** Minutes spent reaching each stage from the one before it. The open stage runs to `now`. */
  stages: { stage: ReleaseStage; minutes: number; open: boolean }[];
  slowestStage: ReleaseStage | null;
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

export function measureReleaseClock(
  times: Partial<Record<ReleaseStage, string>>,
  now: string,
  targetHours = 48,
): ReleaseClockResult {
  if (!times.requested) throw new Error("A release clock needs the time the release was requested.");
  if (!(targetHours > 0)) throw new Error(`targetHours must be positive; received ${targetHours}`);
  const nowMs = ms(now, "now");
  const start = ms(times.requested, "requested");
  if (start > nowMs) throw new Error("The release was requested in the future.");
  let prev = start;
  let gap = false;
  const stages: ReleaseClockResult["stages"] = [];
  for (const stage of RELEASE_STAGES.slice(1)) {
    const at = times[stage];
    if (at === undefined) {
      if (!gap) stages.push({ stage, minutes: Math.max(0, Math.round((nowMs - prev) / 60000)), open: true });
      gap = true;
      continue;
    }
    if (gap) throw new Error(`Stage "${stage}" has a time but an earlier stage does not.`);
    const t = ms(at, stage);
    if (t > nowMs) throw new Error(`Stage "${stage}" is in the future.`);
    if (t < prev) throw new Error(`Stage "${stage}" is earlier than the stage before it.`);
    stages.push({ stage, minutes: Math.round((t - prev) / 60000), open: false });
    prev = t;
  }
  const done = !gap;
  const elapsedMinutes = Math.max(0, Math.round(((done ? prev : nowMs) - start) / 60000));
  const targetMinutes = Math.round(targetHours * 60);
  const minutesLeft = targetMinutes - elapsedMinutes;
  const slowest = stages.reduce<(typeof stages)[number] | null>((m, s) => (!m || s.minutes > m.minutes ? s : m), null);
  return {
    elapsedMinutes,
    targetMinutes,
    minutesLeft,
    status: minutesLeft < 0 ? "LATE" : !done && minutesLeft <= targetMinutes / 4 ? "AT_RISK" : "ON_TIME",
    done,
    stages,
    slowestStage: slowest && slowest.minutes > 0 ? slowest.stage : null,
    formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION,
  };
}

/* -------------------------------------------------------------------- 3. split pool */

export interface SplitPoolInput {
  parentNetGrams: number;
  packGrams: number;
  packsReserved: number;
  /** Beans lost to sweepings and dust while splitting. Measure it; do not assume zero. */
  lossGrams: number;
  feePerPackUsd: DecimalString;
  setupMinutes: number;
  minutesPerPack: number;
  laborPerHourUsd: DecimalString;
  packagingPerPackUsd: DecimalString;
}

export interface SplitPoolQuote {
  packsPossible: number;
  packsReserved: number;
  /** True when every whole pack is reserved. A remainder smaller than one pack does not hold the pool open. */
  ready: boolean;
  tailGrams: number;
  lossGrams: number;
  feesUsd: DecimalString;
  laborUsd: DecimalString;
  packagingUsd: DecimalString;
  marginUsd: DecimalString;
  /** Lowest fee per pack that covers labor and packaging, rounded up to the cent. Null with no packs. */
  breakEvenFeeUsd: DecimalString | null;
  blocks: DeskBlock[];
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

export function quoteSplitPool(i: SplitPoolInput): SplitPoolQuote {
  const parent = int(i.parentNetGrams, "parentNetGrams", 1);
  const pack = int(i.packGrams, "packGrams", 1);
  const reserved = int(i.packsReserved, "packsReserved");
  const loss = int(i.lossGrams, "lossGrams");
  const setup = int(i.setupMinutes, "setupMinutes");
  const per = int(i.minutesPerPack, "minutesPerPack");
  if (loss > parent) throw new Error("lossGrams cannot exceed the weight of the parent bag.");
  const possible = Math.floor((parent - loss) / pack);
  const blocks: DeskBlock[] = [];
  if (possible === 0) blocks.push({ code: "PACK_TOO_LARGE", owner: "importer", reason: "One pack is larger than the bag after loss.", remedy: "Choose a smaller pack size." });
  if (reserved > possible)
    blocks.push({ code: "POOL_OVERSOLD", owner: "importer", reason: `${reserved} packs are reserved and the bag yields ${possible}.`, remedy: "Release the extra reservations or add another bag from the same lot." });

  const n = Math.min(reserved, possible);
  const fees = money(i.feePerPackUsd, "feePerPackUsd") * BigInt(n);
  const labor = n === 0 ? 0n : roundDiv(money(i.laborPerHourUsd, "laborPerHourUsd") * BigInt(setup + per * n), 60n);
  const packaging = money(i.packagingPerPackUsd, "packagingPerPackUsd") * BigInt(n);
  const cost = labor + packaging;
  const cent = 100n; // money is scaled by 10,000, so one cent is 100
  const breakEven = n === 0 ? null : (() => { const raw = (cost + BigInt(n) - 1n) / BigInt(n); return ((raw + cent - 1n) / cent) * cent; })();
  const margin = fees - cost;
  if (n > 0 && margin < 0n)
    blocks.push({ code: "SPLIT_BELOW_COST", owner: "warehouse", reason: "The handling fee does not cover labor and packaging for this split.", remedy: `Charge at least $${formatScaledToMoney(breakEven!).slice(0, -2)} a pack, or split into fewer, larger packs.` });

  return {
    packsPossible: possible,
    packsReserved: reserved,
    ready: possible > 0 && reserved === possible,
    tailGrams: parent - loss - possible * pack,
    lossGrams: loss,
    feesUsd: formatScaledToMoney(fees),
    laborUsd: formatScaledToMoney(labor),
    packagingUsd: formatScaledToMoney(packaging),
    marginUsd: formatScaledToMoney(margin),
    breakEvenFeeUsd: breakEven === null ? null : formatScaledToMoney(breakEven),
    blocks,
    formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION,
  };
}

/* ------------------------------------------------------------ 4. consolidation wave */

export interface WaveRelease {
  releaseId: string;
  ownerAccountId: string;
  destination: string;
  bags: number;
  gramsPerBag: number;
  /** Consolidation needs each owner's consent, because their coffee travels with someone else's. */
  sharingAllowed: boolean;
}

export interface WavePallet {
  destination: string;
  bags: number;
  grams: number;
  items: { releaseId: string; ownerAccountId: string; bags: number }[];
}

export interface WavePlan {
  pallets: WavePallet[];
  /** Pallets needed if every release shipped alone. */
  palletsAlone: number;
  palletsSaved: number;
  blocks: DeskBlock[];
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

/**
 * First-fit decreasing within a destination. A release is split across pallets only when it is too
 * big for one. Simple, repeatable and easy to check by hand; not a claim of the best possible plan.
 */
export function planConsolidationWave(releases: WaveRelease[], maxBagsPerPallet = 10, maxGramsPerPallet = 900_000): WavePlan {
  int(maxBagsPerPallet, "maxBagsPerPallet", 1);
  int(maxGramsPerPallet, "maxGramsPerPallet", 1);
  const seen = new Set<string>();
  const blocks: DeskBlock[] = [];
  const pallets: (WavePallet & { shared: boolean })[] = [];
  let alone = 0;
  const key = (s: string) => s.trim().toUpperCase();
  const sorted = [...releases].sort((a, b) =>
    key(a.destination) < key(b.destination) ? -1 : key(a.destination) > key(b.destination) ? 1
      : b.bags * b.gramsPerBag - a.bags * a.gramsPerBag || (a.releaseId < b.releaseId ? -1 : 1));
  for (const r of sorted) {
    if (seen.has(r.releaseId)) throw new Error(`Release ${r.releaseId} appears twice in this wave.`);
    seen.add(r.releaseId);
    const bags = int(r.bags, "bags", 1);
    const g = int(r.gramsPerBag, "gramsPerBag", 1);
    const cap = Math.min(maxBagsPerPallet, Math.floor(maxGramsPerPallet / g));
    if (cap === 0) {
      blocks.push({ code: "BAG_TOO_HEAVY", owner: "warehouse", reason: `One bag of release ${r.releaseId} is over the pallet weight limit.`, remedy: "Ship it as its own load or raise the limit if the pallet is rated for it." });
      continue;
    }
    alone += Math.ceil(bags / cap);
    let left = bags;
    const put = (p: (typeof pallets)[number], n: number) => {
      p.bags += n; p.grams += n * g; left -= n;
      p.items.push({ releaseId: r.releaseId, ownerAccountId: r.ownerAccountId, bags: n });
    };
    const open = () => { const p = { destination: r.destination.trim(), bags: 0, grams: 0, items: [], shared: r.sharingAllowed }; pallets.push(p); return p; };
    while (left > cap) put(open(), cap);
    const fits = pallets.find((p) =>
      key(p.destination) === key(r.destination) && p.bags + left <= maxBagsPerPallet && p.grams + left * g <= maxGramsPerPallet &&
      (p.items.every((x) => x.ownerAccountId === r.ownerAccountId) || (r.sharingAllowed && p.shared)));
    const target = fits ?? open();
    if (!r.sharingAllowed) target.shared = false;
    put(target, left);
  }
  return {
    pallets: pallets.map(({ shared: _shared, ...p }) => p),
    palletsAlone: alone,
    palletsSaved: alone - pallets.length,
    blocks,
    formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION,
  };
}

/* ---------------------------------------------------------------------- 5. tail lot */

export interface TailLotInput {
  lotId: string;
  bags: number;
  gramsPerBag: number;
  daysStored: number;
  askPerLbUsd: DecimalString;
  storagePerBagMonthUsd: DecimalString;
  /** The importer's monthly cost of money, in percent. Zero if they do not want it counted. */
  carryPctPerMonth: DecimalString;
  tailBags?: number; // default 10: below one pallet
  reviewAfterDays?: number; // default 120
}

export interface TailLotAdvice {
  lotId: string;
  valueUsd: DecimalString;
  monthlyCostUsd: DecimalString;
  costToDateUsd: DecimalString;
  action: "HOLD" | "OFFER_AS_SPLITS" | "ADD_TO_WAVE" | "REVIEW_PRICE";
  reason: string;
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

/** Suggests, never acts. The owner decides what happens to their coffee. */
export function triageTailLot(i: TailLotInput): TailLotAdvice {
  const bags = int(i.bags, "bags", 1);
  const grams = BigInt(bags) * BigInt(int(i.gramsPerBag, "gramsPerBag", 1));
  const days = int(i.daysStored, "daysStored");
  const value = roundDiv(money(i.askPerLbUsd, "askPerLbUsd") * grams * 100000n, 45359237n);
  const carry = roundDiv(value * money(i.carryPctPerMonth, "carryPctPerMonth"), 1_000_000n);
  const monthly = money(i.storagePerBagMonthUsd, "storagePerBagMonthUsd") * BigInt(bags) + carry;
  const toDate = roundDiv(monthly * BigInt(days) * 12n, 365n);
  const tail = bags < (i.tailBags ?? 10);
  const old = days >= (i.reviewAfterDays ?? 120);
  const action: TailLotAdvice["action"] = !tail ? (old ? "REVIEW_PRICE" : "HOLD") : old ? "REVIEW_PRICE" : bags <= 3 ? "OFFER_AS_SPLITS" : "ADD_TO_WAVE";
  const reason = {
    HOLD: "This is still a full pallet or more and is moving at a normal age.",
    OFFER_AS_SPLITS: `${bags} ${bags === 1 ? "bag is" : "bags are"} left. Small packs reach buyers who cannot take a pallet.`,
    ADD_TO_WAVE: `${bags} bags are less than a pallet. They ship cheaper with another release to the same city.`,
    REVIEW_PRICE: `The lot has been stored ${days} days. Ask the owner to taste it again and review the price.`,
  }[action];
  return { lotId: i.lotId, valueUsd: formatScaledToMoney(value), monthlyCostUsd: formatScaledToMoney(monthly), costToDateUsd: formatScaledToMoney(toDate), action, reason, formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION };
}

/* ---------------------------------------------------------------- 6. storage record */

export interface StorageReading { at: string; tempC: number; rhPct: number; sensorId?: string }

export interface StorageRecord {
  coveredMinutes: number;
  insideMinutes: number;
  outsideMinutes: number;
  gapMinutes: number;
  insidePct: number;
  coveragePct: number;
  longestOutsideMinutes: number;
  /** PROVEN needs enough coverage, enough time inside and no long stretch outside. It never speaks to cup score. */
  verdict: "PROVEN" | "OUT_OF_RANGE" | "NOT_ENOUGH_DATA";
  statement: string;
  formulaVersion: typeof WAREHOUSE_DESK_FORMULA_VERSION;
}

const RANK = { OUT_OF_RANGE: 2, NOT_ENOUGH_DATA: 1, PROVEN: 0 } as const;

/** With several sensors the lot is judged by the worst one, so a cool sensor cannot hide a hot corner. */
export function summarizeStorageRecord(readings: StorageReading[], from: string, to: string, limits = STORAGE_LIMITS): StorageRecord {
  const groups = new Map<string, StorageReading[]>();
  for (const r of readings) {
    const k = r.sensorId ?? "", list = groups.get(k);
    if (list) list.push(r); else groups.set(k, [r]);
  }
  if (groups.size < 2) return summarizeOneSensor(readings, from, to, limits);
  const all = [...groups.values()].map((g) => summarizeOneSensor(g, from, to, limits));
  const worst = all.reduce((a, b) => (RANK[b.verdict] > RANK[a.verdict] || (b.verdict === a.verdict && b.insidePct < a.insidePct) ? b : a));
  return { ...worst, statement: `Worst of ${all.length} sensors. ${worst.statement}` };
}

export const STORAGE_LIMITS = { minC: 10, maxC: 24, minRh: 50, maxRh: 70, maxGapMinutes: 120, minCoveragePct: 95, minInsidePct: 95, maxStretchMinutes: 240 };

/** Each reading stands for the time until the next one, but never longer than maxGapMinutes. The rest counts as a gap. */
function summarizeOneSensor(
  readings: StorageReading[],
  from: string,
  to: string,
  limits: typeof STORAGE_LIMITS,
): StorageRecord {
  const a = ms(from, "from"); const b = ms(to, "to");
  if (b <= a) throw new Error("The storage period must end after it starts.");
  const good = (r: StorageReading) => r.tempC >= limits.minC && r.tempC <= limits.maxC && r.rhPct >= limits.minRh && r.rhPct <= limits.maxRh;
  const read = (r: StorageReading) => Number.isFinite(r.tempC) && Number.isFinite(r.rhPct);
  const score = (r: StorageReading) => (!read(r) ? 1 : good(r) ? 0 : 2);
  // Two readings at one moment: keep the worse, whatever order they arrived in.
  const at = new Map<number, StorageReading & { t: number }>();
  for (const r of readings) {
    const x = { ...r, t: ms(r.at, "reading") };
    if (x.t < a || x.t >= b) continue;
    const was = at.get(x.t);
    if (!was || score(x) > score(was)) at.set(x.t, x);
  }
  const rs = [...at.values()].sort((x, y) => x.t - y.t);
  let inside = 0, outside = 0, run = 0, longest = 0;
  for (let k = 0; k < rs.length; k++) {
    const r = rs[k];
    if (!read(r)) { run = 0; continue; }
    const next = k + 1 < rs.length ? rs[k + 1].t : b;
    const span = Math.min(next - r.t, limits.maxGapMinutes * 60000);
    const ok = good(r);
    if (ok) { inside += span; run = 0; } else { outside += span; run += span; longest = Math.max(longest, run); }
    if (next - r.t > limits.maxGapMinutes * 60000) run = 0;
  }
  const total = b - a, covered = inside + outside;
  const pct = (x: number, y: number) => (y === 0 ? 0 : Math.floor((x / y) * 1000) / 10);
  const coveragePct = pct(covered, total), insidePct = pct(inside, covered);
  const verdict: StorageRecord["verdict"] = coveragePct < limits.minCoveragePct ? "NOT_ENOUGH_DATA" : insidePct < limits.minInsidePct || longest > limits.maxStretchMinutes * 60000 ? "OUT_OF_RANGE" : "PROVEN";
  const m = (x: number) => Math.round(x / 60000);
  return {
    coveredMinutes: m(covered), insideMinutes: m(inside), outsideMinutes: m(outside), gapMinutes: m(total - covered), insidePct, coveragePct, longestOutsideMinutes: m(longest), verdict,
    statement: verdict === "NOT_ENOUGH_DATA"
      ? `Sensors covered ${coveragePct}% of the stay, which is too little to make a claim.`
      : `Sensors covered ${coveragePct}% of the stay. The air was inside ${limits.minC} to ${limits.maxC} °C and ${limits.minRh} to ${limits.maxRh}% humidity for ${insidePct}% of that time.${longest ? ` The longest stretch outside was ${m(longest) >= 120 ? `${Math.round(m(longest) / 60)} hours` : `${m(longest)} minutes`}.` : ""}`,
    formulaVersion: WAREHOUSE_DESK_FORMULA_VERSION,
  };
}

/** How many months of storage one split pays for. Null when the margin is not positive. */
export function marginInStorageMonths(marginUsd: DecimalString, storagePerBagMonthUsd: DecimalString): number | null {
  if (compareMoney(marginUsd, "0.0000") <= 0 || compareMoney(storagePerBagMonthUsd, "0.0000") <= 0) return null;
  return Number((parseMoneyToScaled(marginUsd) * 10n) / parseMoneyToScaled(storagePerBagMonthUsd)) / 10;
}
