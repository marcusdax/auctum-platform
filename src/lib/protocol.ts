/**
 * FERMENTATION PROTOCOL vs ROAST PROFILE — Phase 1 of the Flavor Foundry Lot-to-Roast pipeline.
 *
 * A Foundry profile used to be one recipe_versions row holding all 13 dials. It is now two things:
 *   - a FERMENTATION PROTOCOL (the nine process dials) with its own append-only, hash-chained versions
 *     (public.fermentation_protocols / protocol_versions), and
 *   - a ROAST PROFILE (charge / drop / time / DTR) in recipe_versions, pointing at the protocol version it was built for.
 * Editing the tank therefore versions the protocol, never the roast.
 *
 * Old roast versions are append-only and are not rewritten. planBackfill() is the TypeScript twin of the SQL
 * backfill in 20261210000000_foundry_protocols.sql (a parity test checks the two stay in step): it COPIES their
 * process dials into protocol versions and records which protocol version each old roast version maps to.
 *
 * Pure (no React, no Supabase) so `npm test` covers it.
 */
import {
  ALL_DIALS,
  MODES,
  PROCESS_DIALS,
  ROAST_DIALS,
  clampToDial,
  defaultValues,
  predict,
  topFamilies,
  type DialValues,
  type ModeKey,
  type Prediction,
} from "./foundry.ts";

export type Tier = Prediction["tier"];
export const PROCESS_KEYS: string[] = PROCESS_DIALS.map((d) => d.key);
export const ROAST_KEYS: string[] = ROAST_DIALS.map((d) => d.key);
const TIER_NAMES: Tier[] = ["HOUSE", "SEMI", "DE NOVO"];

/** The nine process dials of a full value set, defaults filled in, clamped to each dial's range. */
export function processDials(vals: DialValues): DialValues {
  return Object.fromEntries(PROCESS_DIALS.map((d) => [d.key, clampToDial(d, typeof vals[d.key] === "number" ? vals[d.key] : d.default)]));
}

/** The four roast dials of a full value set. */
export function roastDials(vals: DialValues): DialValues {
  return Object.fromEntries(ROAST_DIALS.map((d) => [d.key, clampToDial(d, typeof vals[d.key] === "number" ? vals[d.key] : d.default)]));
}

/** Process dials equal key by key (missing keys read as the dial default). */
export function sameProcess(a: DialValues, b: DialValues): boolean {
  return PROCESS_DIALS.every((d) => (a[d.key] ?? d.default) === (b[d.key] ?? d.default));
}

/** Tier the process alone implies (the roast dials do not move the tier). */
export function protocolTier(dials: DialValues): Tier {
  return predict({ ...defaultValues(), ...processDials(dials) }).tier;
}

/** Full 13-dial values from a protocol version's dials plus a roast's dials. */
export function mergeDials(protocol: DialValues | null | undefined, roast: DialValues | null | undefined): DialValues {
  return { ...defaultValues(), ...(protocol ? processDials(protocol) : {}), ...(roast ? roastDials(roast) : {}) };
}

/* ------------------------------------------------------------------ rows */

export interface ProtocolVersionRow {
  id: string;
  protocol_id: string;
  version: number;
  dials: DialValues;
  tier: Tier | null;
  notes: string | null;
  hash: string | null;
  prev_hash: string | null;
  is_backfill?: boolean;
  created_at?: string;
  localOnly?: boolean;
}

export interface ProtocolRow {
  id: string;
  owner_id: string | null;
  name: string;
  source_recipe_id: string | null;
  created_at?: string;
}

/** The exact string a protocol version hash is computed over (append-only chain, same scheme as roast versions). */
export function protocolHashInput(p: { protocolId: string; version: number; dials: DialValues; tier: Tier; prevHash: string; notes: string | null }): string {
  return JSON.stringify({ protocol: p.protocolId, version: p.version, dials: p.dials, tier: p.tier, prevHash: p.prevHash, notes: p.notes });
}

export const GENESIS_HASH = "0x0";

/** Row for the next protocol version (the caller adds protocol_id, hash and prev_hash). */
export function nextProtocolVersion(vals: DialValues, existing: Pick<ProtocolVersionRow, "version" | "hash">[]) {
  const dials = processDials(vals);
  const last = existing.reduce<Pick<ProtocolVersionRow, "version" | "hash"> | null>((m, r) => (!m || r.version > m.version ? r : m), null);
  return {
    version: (last?.version ?? 0) + 1,
    dials,
    tier: protocolTier(dials),
    prevHash: last?.hash ?? GENESIS_HASH,
  };
}

/* ------------------------------------------------------------------ roast side */

/** Shape stored in recipe_versions.foundry by NEW saves (v2): the roast dials only. v1 (legacy) carried all 13. */
export interface FoundryPayloadV2 {
  v: 2;
  dials: DialValues;
  mode: ModeKey;
  kg: number;
  tier: Tier;
  band: [number, number];
  top: string[];
  protocol_version_id: string | null;
}

/** Columns for a roast-only recipe_versions row. The predicted cup still uses all 13 dials. */
export function toRoastFields(vals: DialValues, mode: ModeKey, kg: number, protocolVersionId: string | null, protocolLabel?: string) {
  const p = predict(vals);
  const foundry: FoundryPayloadV2 = {
    v: 2,
    dials: roastDials(vals),
    mode,
    kg,
    tier: p.tier,
    band: p.band,
    top: topFamilies(p).map((f) => f.code),
    protocol_version_id: protocolVersionId,
  };
  return {
    charge_temp_c: vals.charge,
    drop_temp_c: vals.drop,
    duration_s: Math.round(vals.duration),
    notes: `Flavor Foundry — ${MODES.find((m) => m.key === mode)?.label} · roast${protocolLabel ? ` on ${protocolLabel}` : ""} · ${p.tier} · band ${p.band[0]}–${p.band[1]} · ${foundry.top.join(" / ")}`,
    foundry,
    protocol_version_id: protocolVersionId,
  };
}

/** Which protocol version a roast version belongs to: its own pointer first, then the backfill map for legacy rows. */
export function protocolVersionIdFor(
  row: { id: string; protocol_version_id?: string | null; foundry?: unknown },
  links: { recipe_version_id: string; protocol_version_id: string }[],
): string | null {
  if (row.protocol_version_id) return row.protocol_version_id;
  const f = row.foundry as { protocol_version_id?: unknown } | null | undefined;
  if (f && typeof f.protocol_version_id === "string") return f.protocol_version_id;
  return links.find((l) => l.recipe_version_id === row.id)?.protocol_version_id ?? null;
}

/* ------------------------------------------------------------------ backfill (twin of the SQL) */

export interface LegacyRoastRow {
  id: string;
  recipe_id: string;
  version: number;
  hash: string | null;
  foundry: unknown;
  owner_id: string | null;
  recipe_name: string;
  created_at?: string;
}

export interface PlannedProtocolVersion {
  version: number;
  dials: DialValues;
  tier: Tier | null;
  hash: string | null;
  prev_hash: string;
  notes: string;
  /** roast version ids that map to this protocol version */
  roastVersionIds: string[];
}

export interface PlannedProtocol {
  source_recipe_id: string;
  owner_id: string;
  name: string;
  versions: PlannedProtocolVersion[];
}

/** Numeric process dials present in a legacy foundry payload (what foundry_process_dials() does in SQL); null if none/not Foundry. */
export function legacyProcessDials(foundry: unknown): DialValues | null {
  const f = foundry as { dials?: unknown } | null | undefined;
  if (!f || typeof f !== "object" || !f.dials || typeof f.dials !== "object" || Array.isArray(f.dials)) return null;
  const out: DialValues = {};
  for (const k of PROCESS_KEYS) {
    const v = (f.dials as Record<string, unknown>)[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

const sameLegacy = (a: DialValues, b: DialValues) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * One protocol per recipe with Foundry roast versions; a new protocol version only when the process dials differ from the
 * previous roast version's. Protocol versions inherit the source roast version's hash; prev_hash chains them.
 */
export function planBackfill(rows: LegacyRoastRow[]): PlannedProtocol[] {
  const byRecipe = new Map<string, LegacyRoastRow[]>();
  for (const r of [...rows].sort((a, b) => a.recipe_id.localeCompare(b.recipe_id) || a.version - b.version)) {
    if (!r.owner_id) continue;
    (byRecipe.get(r.recipe_id) ?? byRecipe.set(r.recipe_id, []).get(r.recipe_id)!).push(r);
  }
  const out: PlannedProtocol[] = [];
  for (const [recipeId, list] of byRecipe) {
    let plan: PlannedProtocol | null = null;
    let lastDials: DialValues | null = null;
    let lastHash = GENESIS_HASH;
    for (const r of list) {
      const d = legacyProcessDials(r.foundry);
      if (!d) continue;
      if (!plan) {
        plan = { source_recipe_id: recipeId, owner_id: r.owner_id!, name: `Process · ${r.recipe_name}`.slice(0, 120), versions: [] };
        out.push(plan);
      }
      if (!lastDials || !sameLegacy(lastDials, d)) {
        const tier = (r.foundry as { tier?: string }).tier;
        plan.versions.push({
          version: plan.versions.length + 1,
          dials: d,
          tier: TIER_NAMES.includes(tier as Tier) ? (tier as Tier) : null,
          hash: r.hash,
          prev_hash: lastHash,
          notes: `Copied from roast V${r.version} (legacy Foundry save)`,
          roastVersionIds: [],
        });
        lastDials = d;
        lastHash = r.hash as string;
      }
      plan.versions[plan.versions.length - 1].roastVersionIds.push(r.id);
    }
  }
  return out;
}

/** True when every legacy dial key is one the model knows (guards the SQL key list against drift). */
export const KNOWN_DIAL_KEYS = new Set(ALL_DIALS.map((d) => d.key));
