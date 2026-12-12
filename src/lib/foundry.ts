/**
 * FLAVOR FOUNDRY — the dial model behind the roaster's Flavor Foundry tool.
 *
 * Source: "The Flavor Foundry Menu" (Edition II, ODASI Technologies) — the nine
 * process dials of Part I, the sensory families S-01…S-09 of Door II, the three
 * composition modes and their MOQs, and the illustrative Accent-mode lot
 * economics. Roast dials map 1:1 onto public.recipe_versions columns so a
 * Foundry profile IS a recipe version (charge/drop/duration + `foundry` jsonb).
 *
 * Everything here is pure (no React, no Supabase) so `npm test` covers it.
 * The prediction is a transparent heuristic, labelled as such in the UI —
 * not a trained model. Real coefficients come from executed-lot data.
 */

import { CUPPER_FEE_USD, DESIGN_FEE_USD, ESCROW_FEE_PCT } from "./lotRequests.ts";
export type DialGroup = "process" | "roast";

export interface DialDef {
  key: string;
  group: DialGroup;
  label: string;
  /** one-line direction shown under the knob */
  hint: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit: string;
  /** optional named stops (value → label) for categorical dials */
  stops?: string[];
}

/** The nine control dials, labels and house positions as on the ACTUM reference board
 *  (Desktop/ACTUM/app — components/craft/DialBoard.tsx, craft.md §S4). */
export const PROCESS_DIALS: DialDef[] = [
  { key: "ripeness", group: "process", label: "Fruit ripeness at pick", hint: "Riper cherry, more sugar to ferment — and less margin for error.", min: 0, max: 4, step: 1, default: 2, unit: "", stops: ["80% ripe", "86% ripe", "92% ripe", "96% ripe", "100% ripe"] },
  { key: "substrate", group: "process", label: "Depulp / mucilage retention", hint: "More mucilage left on: more fuel, sweeter, wider defect funnel.", min: 0, max: 4, step: 1, default: 3, unit: "", stops: ["0% retained", "25% retained", "50% retained", "75% retained", "100% retained"] },
  { key: "inoculum", group: "process", label: "Microbe & yeast strain", hint: "Wild keeps terroir; a pitched strain buys reproducibility.", min: 0, max: 4, step: 1, default: 1, unit: "", stops: ["Wild native", "Champagne", "Lactic mix", "Koji spore", "S. cerevisiae"] },
  { key: "temp", group: "process", label: "Temperature", hint: "Cold keeps florals; warm drives tropical esters — and risk.", min: 16, max: 28, step: 0.5, default: 21.5, unit: "°C" },
  { key: "hours", group: "process", label: "Time", hint: "Hours in the tank. Long runs build depth, then funk.", min: 12, max: 120, step: 6, default: 72, unit: "H" },
  { key: "oxygen", group: "process", label: "Oxygen (aerobic↔anaerobic)", hint: "Less oxygen, more ester and lactic weight.", min: 0, max: 4, step: 1, default: 3, unit: "", stops: ["Full aerobic", "Semi-aerobic", "Semi-anaerobic", "Anaerobic", "Vacuum seal"] },
  { key: "agitation", group: "process", label: "Agitation", hint: "Still tanks stratify; movement buys a uniform lot.", min: 0, max: 4, step: 1, default: 2, unit: "", stops: ["Still", "1× daily", "2× daily", "4× daily", "Continuous"] },
  { key: "drying", group: "process", label: "Drying curve", hint: "Land at 10.5–11.5% moisture; slow integrates, fast locks volatiles.", min: 0, max: 4, step: 1, default: 2, unit: "", stops: ["Fast drop", "Standard", "Slow ramp", "Stepped", "Raised-bed slow"] },
  { key: "rest", group: "process", label: "Rest & stabilization", hint: "Days of rest before the lot ships; settles harsh edges.", min: 0, max: 90, step: 5, default: 30, unit: "DAYS" },
];

export const ROAST_DIALS: DialDef[] = [
  { key: "charge", group: "roast", label: "Charge", hint: "Bean-temp at charge. Higher speeds the front end.", min: 160, max: 240, step: 1, default: 200, unit: "°C" },
  { key: "drop", group: "roast", label: "Drop", hint: "End temperature. Higher = darker, more body, less acidity.", min: 190, max: 235, step: 0.5, default: 208, unit: "°C" },
  { key: "duration", group: "roast", label: "Roast time", hint: "Total time charge → drop.", min: 360, max: 900, step: 5, default: 600, unit: "s" },
  { key: "dtr", group: "roast", label: "Development", hint: "Share of the roast after first crack (DTR).", min: 10, max: 30, step: 0.5, default: 20, unit: "%" },
];

export const ALL_DIALS = [...PROCESS_DIALS, ...ROAST_DIALS];

export type DialValues = Record<string, number>;

export function defaultValues(): DialValues {
  return Object.fromEntries(ALL_DIALS.map((d) => [d.key, d.default]));
}

export function clampToDial(d: DialDef, v: number): number {
  if (!Number.isFinite(v)) return d.default;
  const c = Math.min(d.max, Math.max(d.min, v));
  const snapped = Math.round((c - d.min) / d.step) * d.step + d.min;
  return Number(Math.min(d.max, snapped).toFixed(4));
}

export function formatDial(d: DialDef, v: number): string {
  if (d.stops) return (d.stops[Math.round(v - d.min)] ?? String(v)).toUpperCase();
  if (d.unit === "H") return `${Math.round(v)}H`;
  if (d.unit === "DAYS") return `${Math.round(v)} DAYS`;
  if (d.unit === "s") return `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}`;
  const digits = d.step < 0.1 ? 2 : d.step < 1 ? 1 : 0;
  return `${v.toFixed(digits)}${d.unit === "%" ? "%" : d.unit ? ` ${d.unit}` : ""}`;
}

/* ------------------------------------------------------------------ */
/* Sensory prediction — S-01 … S-09                                    */
/* ------------------------------------------------------------------ */

export const FAMILIES = [
  { code: "S-01", name: "Crystalline & Floral" },
  { code: "S-02", name: "Citrus & High Acid" },
  { code: "S-03", name: "Orchard & Stone Fruit" },
  { code: "S-04", name: "Red Berry & Cherry" },
  { code: "S-05", name: "Dark Berry & Preserve" },
  { code: "S-06", name: "Tropical & Exotic" },
  { code: "S-07", name: "Confection & Candy" },
  { code: "S-08", name: "Chocolate, Nut & Caramel" },
  { code: "S-09", name: "Creamy & Lactic" },
] as const;

const n = (d: DialDef, v: number) => (v - d.min) / (d.max - d.min || 1);
const byKey = Object.fromEntries(ALL_DIALS.map((d) => [d.key, d]));
const norm = (vals: DialValues, k: string) => n(byKey[k], vals[k] ?? byKey[k].default);
const bell = (x: number, mu: number, w: number) => Math.exp(-((x - mu) ** 2) / (2 * w * w));
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export interface Prediction {
  /** 0–15 intensity per family (CVA-style descriptive scale) */
  intensity: Record<string, number>;
  /** expected score band */
  band: [number, number];
  /** 0–1: share of ways to lose the lot */
  risk: number;
  /** process tier, per the menu: HOUSE / SEMI / DE NOVO */
  tier: "HOUSE" | "SEMI" | "DE NOVO";
  warnings: string[];
}

export function predict(vals: DialValues): Prediction {
  const o = norm(vals, "oxygen"); // 0 open … 1 sealed
  const t = norm(vals, "temp");
  const h = norm(vals, "hours");
  const ripe = norm(vals, "ripeness");
  const strain = Math.round(vals.inoculum ?? 1); // 0 wild,1 champagne,2 lactic,3 koji,4 cerevisiae
  const inoc = strain === 0 ? 0 : 0.6 + strain * 0.1;
  const sub = norm(vals, "substrate");
  const agi = norm(vals, "agitation");
  const dry = norm(vals, "drying"); // 0 fast … 1 slow
  const rest = norm(vals, "rest");
  const drop = norm(vals, "drop");
  const dtr = norm(vals, "dtr");
  const dur = norm(vals, "duration");
  const light = 1 - drop;

  const raw: Record<string, number> = {
    "S-01": light * (1 - t) * (1 - sub * 0.6) * (1 - h * 0.5) * 1.3 + (strain === 1 ? 0.15 : 0),
    "S-02": light * (1 - ripe) * 0.9 + (1 - o) * 0.3,
    "S-03": bell(sub, 0.5, 0.3) * light * 0.9 + ripe * 0.2 + (strain === 1 ? 0.15 : 0),
    "S-04": o * 0.4 + bell(h, 0.4, 0.25) * 0.5 + ripe * 0.2,
    "S-05": sub * 0.5 + h * 0.4 + dry * 0.3 + ripe * 0.2 - light * 0.1,
    "S-06": t * 0.7 + o * 0.3 + sub * 0.3 + (strain === 4 ? 0.25 : 0),
    "S-07": sub * 0.4 + ripe * 0.3 + bell(drop, 0.45, 0.25) * 0.5 + (strain === 3 ? 0.2 : 0),
    "S-08": drop * 0.8 + dtr * 0.5 + dur * 0.2 + rest * 0.15,
    "S-09": o * 0.4 + (strain === 2 ? 0.55 : 0) + bell(t, 0.4, 0.25) * 0.2,
  };
  const intensity = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number((clamp01(v / 1.3) * 15).toFixed(1))]));

  const warnings: string[] = [];
  if ((vals.temp ?? 21.5) > 25 && strain === 0) warnings.push("Wild culture above 25 °C — spoilage flora can outrun the ferment. Pitch a strain or cool the tank.");
  if ((vals.hours ?? 72) > 96 && o > 0.7) warnings.push("Sealed beyond 96 h — boozy, alcoholic notes start to bury the florals.");
  if (sub > 0.7 && dry < 0.3) warnings.push("Full mucilage with a fast drying drop — case-hardening risk; staleness can surface within four months.");
  if (agi === 0 && (vals.hours ?? 72) > 72) warnings.push("Still tank for over 72 h — top and bottom will cup as different coffees.");
  if (strain === 3) warnings.push("Koji spore is a DE NOVO route — needs real mycology capability and food-safety controls at the mill.");
  if ((vals.drop ?? 208) > 222 && light < 0.3) warnings.push("Drop above 222 °C roasts out the florals you built in the tank.");

  const risk = clamp01(0.08 + t * 0.25 + h * 0.2 + sub * 0.15 + ripe * 0.1 + (1 - dry) * 0.08 + (agi === 0 ? 0.08 : 0) + warnings.length * 0.06);
  const ambition = clamp01(o * 0.3 + inoc * 0.25 + sub * 0.2 + h * 0.2 + (strain === 3 ? 0.3 : 0));
  const tier: Prediction["tier"] = ambition > 0.7 || risk > 0.7 ? "DE NOVO" : ambition > 0.35 ? "SEMI" : "HOUSE";
  const mid = 84 + ambition * 5 - risk * 3 + light * 1.2;
  const spread = 0.8 + risk * 2.2;
  const band: [number, number] = [Number((mid - spread / 2).toFixed(1)), Number(Math.min(95, mid + spread / 2).toFixed(1))];
  return { intensity, band, risk: Number(risk.toFixed(2)), tier, warnings };
}

export function topFamilies(p: Prediction, k = 3) {
  return FAMILIES.map((f) => ({ ...f, v: p.intensity[f.code] ?? 0 }))
    .sort((a, b) => b.v - a.v)
    .slice(0, k);
}

/* ------------------------------------------------------------------ */
/* Composition modes, MOQ and the quote                                */
/* ------------------------------------------------------------------ */

/** Foundry tiers and minimums as on the ACTUM reference site (FoundryTiers.tsx). One bag = 60 kg. */
export const TIERS = {
  HOUSE: { moqKg: 300, minimum: "5 BAGS / 300 KG", lead: "CURRENT HARVEST WINDOW", card: "HOUSE-SIGNED", blurb: "Order from standing Foundry recipes — the fastest path to an authored profile." },
  SEMI: { moqKg: 600, minimum: "10 BAGS / 600 KG", lead: "ONE HARVEST SEASON", card: "CO-SIGNED", blurb: "Tune the nine dials against a house base; the recipe card is co-signed." },
  "DE NOVO": { moqKg: 600, minimum: "6–18 MONTHS", lead: "6–18 MONTHS, HARVEST-PACED", card: "FIRST EDITION — NAMED", blurb: "A new process authored from zero with the R&D lineage; harvest-season partnership, by application." },
} as const;

/** Composition modes (Flavor Foundry Menu): how the process is applied to the base lot. */
export const MODES = [
  { key: "accent", label: "Accent", mul: 1, blurb: "One primitive on the bulk plus a dosed 5–15% sub-lot. Cheapest, most forgiving — recommended for a first lot." },
  { key: "sequential", label: "Sequential", mul: 1.2, blurb: "Protocols in stages on one lot (e.g. carbonic, then thermal shock)." },
  { key: "parallel", label: "Parallel", mul: 1.35, blurb: "Split the harvest into sub-lots, process each differently, re-blend green." },
] as const;
export type ModeKey = (typeof MODES)[number]["key"];

/** Community Compositions: below the minimum, buy a share of a pooled engineered lot. */
export const COMMUNITY_SHARE_KG = [25, 50] as const;

/** The royalty surcharge on recipe royalties (decided by Marcus, 2026-10-27): the buyer pays the royalty PLUS 15% on top, the
 *  author keeps 100% of the royalty, and AUCTUM keeps the 15%. It is shown to the buyer as its own line at the quote and on the
 *  invoice, never netted out of the author's share. Whole-dollar amounts here (the estimator); the funding rules use cents. */
export const ROYALTY_SURCHARGE_BPS = 1500;

export interface RoyaltySplit {
  /** what the author receives: 100% of the royalty */
  author: number;
  /** the 15% royalty surcharge, disclosed, on top of the royalty */
  platformFee: number;
  /** what the buyer pays for the royalty line: author + platformFee */
  buyerPays: number;
}

export function royaltySplit(royalty: number): RoyaltySplit {
  const author = Math.max(0, Math.round(royalty));
  const platformFee = Math.round((author * ROYALTY_SURCHARGE_BPS) / 10_000);
  return { author, platformFee, buyerPays: author + platformFee };
}

export interface Quote {
  mode: ModeKey;
  kg: number;
  moqKg: number;
  basePerKg: number;
  upliftPerKg: number;
  /** the $900 Design & Protocol Fee (50% of it creditable against a LATER lot, never this one) */
  designFee: number;
  /** the 1.5% Ledger & Escrow Fee on the farm's price for the lot */
  escrowFee: number;
  /** the independent cupper fee for the tier ($75, or $300 for De Novo) */
  cupperFee: number;
  /** the author's royalty (100% goes to the author) */
  royalty: number;
  /** the 15% royalty surcharge, paid by the buyer on top of the royalty */
  royaltyFee: number;
  ipPackage: number;
  verification: number;
  total: number;
  perKg: number;
  lead: string;
  belowMoq: boolean;
}

/** Scenario pricing scaled from the menu's 600 lb Accent example (≈$6.50/lb uplift ≈ $14.33/kg, $540 royalty + 15% platform
 *  fee on it, $450 IP package, $350 verification). Base green defaults to the $5.70/lb ≈ $12.57/kg verified farmgate. AUCTUM's
 *  Foundry fees follow the upfront quote (lotRequestQuote, prices lowered 2026-10-28): the $900 Design & Protocol Fee, the
 *  cupper fee and the 1.5% Ledger & Escrow Fee on the farm's price, all on top. Planning numbers, not a price list — the UI says so. */
export function quote(mode: ModeKey, kg: number, tier: Prediction["tier"], basePerKg = 12.57): Quote {
  const m = MODES.find((x) => x.key === mode) ?? MODES[0];
  const lots = Math.max(0, Math.round(kg));
  const tierMul = tier === "HOUSE" ? 0.8 : tier === "SEMI" ? 1 : 1.35;
  const upliftPerKg = Number((14.33 * tierMul * m.mul).toFixed(2));
  const designFee = DESIGN_FEE_USD;
  const cupperFee = CUPPER_FEE_USD[tier];
  const royalty = Math.round(1.98 * lots * tierMul);
  const ipPackage = 450;
  const verification = 350;
  const royaltyFee = royaltySplit(royalty).platformFee;
  const farmPrice = lots * (basePerKg + upliftPerKg);
  const escrowFee = Math.round((farmPrice * ESCROW_FEE_PCT) / 100);
  const total = Math.round(farmPrice + designFee + cupperFee + escrowFee + royalty + royaltyFee + ipPackage + verification);
  const t = TIERS[tier];
  return { mode: m.key, kg: lots, moqKg: t.moqKg, basePerKg, upliftPerKg, designFee, escrowFee, cupperFee, royalty, royaltyFee, ipPackage, verification, total, perKg: lots ? Number((total / lots).toFixed(2)) : 0, lead: t.lead, belowMoq: lots < t.moqKg };
}

/* ------------------------------------------------------------------ */
/* Recipe-version linkage                                              */
/* ------------------------------------------------------------------ */

/** Shape stored in public.recipe_versions.foundry (jsonb). */
export interface FoundryPayload {
  v: 1;
  dials: DialValues;
  mode: ModeKey;
  kg: number;
  tier: Prediction["tier"];
  band: [number, number];
  top: string[];
}

export function toRecipeFields(vals: DialValues, mode: ModeKey, kg: number) {
  const p = predict(vals);
  const foundry: FoundryPayload = { v: 1, dials: { ...vals }, mode, kg, tier: p.tier, band: p.band, top: topFamilies(p).map((f) => f.code) };
  return {
    charge_temp_c: vals.charge,
    drop_temp_c: vals.drop,
    duration_s: Math.round(vals.duration),
    notes: `Flavor Foundry — ${MODES.find((m) => m.key === mode)?.label} · ${p.tier} · band ${p.band[0]}–${p.band[1]} · ${foundry.top.join(" / ")}`,
    foundry,
  };
}

/** Load dials from any recipe version: Foundry payload first, then the plain roast columns. */
export function fromRecipeVersion(row: { charge_temp_c?: number | null; drop_temp_c?: number | null; duration_s?: number | null; foundry?: unknown }): { values: DialValues; mode: ModeKey; kg: number } {
  const base = defaultValues();
  const f = row.foundry as Partial<FoundryPayload> | null | undefined;
  const dials = f && typeof f === "object" && f.dials && typeof f.dials === "object" ? f.dials : {};
  const merged: DialValues = { ...base };
  for (const d of ALL_DIALS) {
    const v = (dials as DialValues)[d.key];
    if (typeof v === "number") merged[d.key] = clampToDial(d, v);
  }
  if (row.charge_temp_c != null) merged.charge = clampToDial(byKey.charge, Number(row.charge_temp_c));
  if (row.drop_temp_c != null) merged.drop = clampToDial(byKey.drop, Number(row.drop_temp_c));
  if (row.duration_s != null) merged.duration = clampToDial(byKey.duration, Number(row.duration_s));
  const mode = MODES.some((m) => m.key === f?.mode) ? (f!.mode as ModeKey) : "accent";
  const kg = typeof f?.kg === "number" && f.kg > 0 ? f.kg : 300;
  return { values: merged, mode, kg };
}

/** Prefilled RFQ deep link into Order Pipeline → RFQ (the ordering flow). */
export function rfqLink(name: string, vals: DialValues, mode: ModeKey, kg: number): string {
  const p = predict(vals);
  const spec = `Flavor Foundry spec — ${MODES.find((m) => m.key === mode)?.label} mode, ${p.tier}. Target ${topFamilies(p).map((f) => `${f.code} ${f.name}`).join(", ")}; band ${p.band[0]}–${p.band[1]}. Dials: ${PROCESS_DIALS.map((d) => `${d.label} ${formatDial(d, vals[d.key])}`).join("; ")}.`;
  const qs = new URLSearchParams({ tier: "roaster", tool: "order-pipeline", tab: "rfq", rfq_title: name, rfq_spec: spec, rfq_qty: String(Math.round(kg)) });
  return `/app/biz?${qs.toString()}`;
}

/* ------------------------------------------------------------------ */
/* Community Compositions — pooled Foundry lots in 25 / 50 kg shares   */
/* ------------------------------------------------------------------ */

export type ShareKg = (typeof COMMUNITY_SHARE_KG)[number];

export interface Composition {
  id: string;
  title: string;
  description: string;
  directions: string;
  dials: DialValues;
  mode: ModeKey;
  tier: Prediction["tier"];
  targetKg: number;
  committedKg: number;
  roasters: number;
  deadline: string;
  localOnly?: boolean;
  /** illustrative card only — no live pool behind it, takes no commitments */
  example?: boolean;
}

/** Per-kg share price. Assumption: the pooled lot is priced as one lot at its target (same quote() stack), the
 *  IP package stays with the platform-held composition (not charged to shares), and the small 25 kg share
 *  carries a 6% handling premium over the 50 kg share. */
export function sharePrice(c: Pick<Composition, "mode" | "tier" | "targetKg">, share: ShareKg): number {
  const q = quote(c.mode, c.targetKg, c.tier);
  const pooledPerKg = (q.total - q.ipPackage) / Math.max(1, q.kg);
  return Number((pooledPerKg * (share === 25 ? 1.06 : 1)).toFixed(2));
}

export function fillPct(c: Pick<Composition, "committedKg" | "targetKg">): number {
  return c.targetKg > 0 ? Math.min(100, Math.round((c.committedKg / c.targetKg) * 100)) : 0;
}

/** Remaining kg, and whether a commitment of `shares` × `share` kg fits. */
export function canCommit(c: Pick<Composition, "committedKg" | "targetKg">, share: ShareKg, shares: number): { kg: number; ok: boolean; remaining: number } {
  const remaining = Math.max(0, c.targetKg - c.committedKg);
  const kg = share * Math.max(0, Math.floor(shares));
  return { kg, ok: kg > 0 && kg <= remaining, remaining };
}

/** A new composition from a Foundry profile; pools to the tier MOQ. */
export function compositionFromProfile(title: string, vals: DialValues, mode: ModeKey, description?: string): Composition {
  const p = predict(vals);
  const fam = topFamilies(p).map((f) => f.name.toLowerCase()).join(", ");
  return {
    id: `local-${Date.now().toString(36)}`,
    title,
    description: description || `A pooled ${p.tier} lot leaning ${fam}; predicted band ${p.band[0]}–${p.band[1]}.`,
    directions: "Commit 25 or 50 kg shares. The lot executes at origin once the pool reaches its minimum; each share ships and invoices separately.",
    dials: { ...vals },
    mode,
    tier: p.tier,
    targetKg: TIERS[p.tier].moqKg,
    committedKg: 0,
    roasters: 0,
    deadline: new Date(Date.now() + 30 * 864e5).toISOString(),
    localOnly: true,
  };
}

/** Order Pipeline RFQ for a committed share. */
export function shareRfqLink(c: Composition, kg: number): string {
  const qs = new URLSearchParams({ tier: "roaster", tool: "order-pipeline", tab: "rfq", rfq_title: `Community share — ${c.title}`, rfq_spec: `Community Composition ${c.id}: ${kg} kg share of a ${c.targetKg} kg ${c.tier} pooled lot (${MODES.find((m) => m.key === c.mode)?.label} mode).`, rfq_qty: String(kg) });
  return `/app/biz?${qs}`;
}

const seed = (over: DialValues): DialValues => ({ ...defaultValues(), ...over });
/** Illustrative example pools (labelled as such in the UI; no real commitments). */
export const SEED_COMPOSITIONS: Composition[] = [
  { id: "cc-white-peach", example: true, title: "Example — White Peach Geisha, Pichia-accented", description: "A stone-fruit lot built on a washed Geisha base with a lactic accent; jasmine top note, silky body.", directions: "50 kg shares suit a seasonal single-origin; 25 kg for a limited release. Execution starts when the pool fills.", dials: seed({ temp: 19, hours: 48, inoculum: 2 }), mode: "accent", tier: "HOUSE", targetKg: 300, committedKg: 0, roasters: 0, deadline: "2026-11-21T23:59:00Z" },
  { id: "cc-koji-cocoa", example: true, title: "Example — Koji Cocoa Natural", description: "Koji-spore natural with long rest — cocoa, dried fig, rum-raisin depth for espresso.", directions: "Best as an espresso component. Commit by the deadline; unfilled pools roll to the next harvest window.", dials: seed({ inoculum: 3, hours: 96, rest: 60 }), mode: "sequential", tier: "SEMI", targetKg: 600, committedKg: 0, roasters: 0, deadline: "2026-12-05T23:59:00Z" },
];
